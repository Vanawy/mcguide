use mcguide_core::*;

fn source(steps: &str) -> String {
    format!("mcguide 1\nminecraft: 26.3\n{steps}")
}

#[test]
fn shipped_example_compiles_with_exact_removed_states() {
    let result = compile(include_str!(
        "../../../.agents/skills/mcguide/assets/example.mcguide"
    ));
    assert!(result.diagnostics.is_empty(), "{:?}", result.diagnostics);
    let guide = result.guide.unwrap();
    assert_eq!(guide.steps.len(), 5);
    assert_eq!(guide.steps[0].added.len(), 3);
    assert_eq!(guide.steps[2].removed[0].state.properties["axis"], "x");
    assert_eq!(guide.steps[2].added[0].state.properties["power"], "0");
    assert_eq!(guide.steps[3].markers_added[0].kind, MarkerKind::Mob);
    assert!(guide.steps[4].added.is_empty() && guide.steps[4].removed.is_empty());
}

#[test]
fn description_excludes_changes_comments_and_supports_escaped_markers() {
    let result = compile(&source(
        "begin\ndescription: First line\n# hidden\n+ stone @ -1,0,0;\n\nLast line\n\\end\n\\# visible\nend",
    ));
    let guide = result.guide.unwrap();
    assert_eq!(
        guide.steps[0].description,
        "First line\n\nLast line\nend\n# visible"
    );
    assert_eq!(guide.steps[0].added[0].pos, Position([-1, 0, 0]));
}

#[test]
fn replacement_is_order_independent_and_removal_properties_are_guards() {
    let result = compile(&source(
        "begin\n+ oak_log[axis=x] @ 1,2,3\nend\nbegin\n+ oak_log @ 1,2,3\n- oak_log @ 1,2,3\nend",
    ));
    let guide = result.guide.unwrap();
    assert_eq!(guide.steps[1].removed[0].state.properties["axis"], "x");
    assert_eq!(guide.steps[1].added[0].state.properties["axis"], "y");
}

#[test]
fn occupied_positions_and_wrong_guards_are_actionable_conflicts() {
    for (change, code) in [
        ("+ stone @ 0,0,0", "occupied-position"),
        ("- oak_log[axis=x] @ 0,0,0", "removal-conflict"),
        ("- stone @ 9,0,0", "missing-block"),
    ] {
        let result = compile(&source(&format!(
            "begin\n+ oak_log @ 0,0,0\nend\nbegin\n{change}\nend"
        )));
        assert!(result.guide.is_none());
        let error = result.diagnostics.iter().find(|d| d.code == code).unwrap();
        assert_eq!(error.step, Some(1));
        assert!(error.position.is_some());
        assert_eq!(error.span.line, 7);
    }
}

#[test]
fn invalid_identifiers_properties_and_duplicate_positions_fail() {
    for change in [
        "+ redstoen @ 0,0,0",
        "+ stone[axis=x] @ 0,0,0",
        "+ oak_log[axis=diagonal] @ 0,0,0",
        "+ stone @ 0,0,0; 0,0,0",
        "+ stone @ 1.5,0,0",
        "+ stone @ 1,2",
        "+ air @ 0,0,0",
    ] {
        assert!(
            compile(&source(&format!("begin\n{change}\nend")))
                .guide
                .is_none(),
            "{change}"
        );
    }
}

#[test]
fn unknown_prose_reference_warns_without_invalidating_geometry() {
    let result = compile(&source(
        "begin\ntitle: Use [redstone] and [unobtainium]\nend",
    ));
    assert!(result.guide.is_some());
    assert_eq!(result.diagnostics.len(), 1);
    assert_eq!(result.diagnostics[0].severity, Severity::Warning);
    let tokens = &result.guide.unwrap().steps[0].title_tokens;
    assert!(tokens.iter().any(|t| matches!(t, TextToken::Reference { label, kind, .. } if label == "Redstone" && kind == "item")));
}

#[test]
fn invalid_boundaries_and_game_versions_fail_without_partial_guide() {
    for input in [
        "begin\nend",
        "mcguide 1\nminecraft: 26.3\nbegin",
        "mcguide 1\nminecraft: 26.3\nbegin\nbegin\nend",
        "mcguide 1\nminecraft: 1.21.4\nbegin\nend",
    ] {
        assert!(compile(input).guide.is_none());
    }
}
