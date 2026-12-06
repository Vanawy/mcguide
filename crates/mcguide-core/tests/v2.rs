use mcguide_core::*;

fn guide(body: &str) -> String {
    format!("mcguide 2\nminecraft: 26.3\n{body}")
}

#[test]
fn range_bounds_coalescing_and_replacement_use_logical_states() {
    let result = compile(&guide(
        "begin\n+ oak_log @ 2,1,0..0,0,0; 1,1,0\nend\nbegin\n+ stone @ 0,0,0..2,1,0\n- oak_log[axis=y] @ 2,1,0..0,0,0; 1,1,0\nend",
    ));
    assert!(result.guide.is_some(), "{:?}", result.diagnostics);
    assert_eq!(result.operations, "20");
    assert_eq!(result.guide.as_ref().unwrap().steps[0].added.len(), 6);
    assert_eq!(result.guide.unwrap().steps[1].removed.len(), 6);
    assert!(
        result
            .diagnostics
            .iter()
            .all(|d| d.severity == Severity::Warning)
    );
    let conflict = compile(&guide(
        "begin\n+ placeholder:roof @ 0,0,0\n+ placeholder:trim @ 0,0,0\nend",
    ));
    assert!(conflict.guide.is_none());
    assert!(
        conflict
            .diagnostics
            .iter()
            .any(|d| d.code == "overlap-conflict")
    );
}

#[test]
fn removal_guard_union_is_preserved_and_incompatible_guards_fail() {
    let valid = guide(
        "begin\n+ oak_log[axis=x] @ 0,0,0\nend\nbegin\n- oak_log @ 0,0,0\n- oak_log[axis=x] @ 0,0,0\nend",
    );
    assert!(compile(&valid).guide.is_some());
    assert!(
        compile(&valid.replace("- oak_log @", "- oak_log[axis=y] @"))
            .guide
            .is_none()
    );
    assert!(
        compile(&valid.replace("+ oak_log[axis=x]", "+ oak_log[axis=z]"))
            .guide
            .is_none()
    );
}

#[test]
fn budgets_precede_any_expansion_and_metadata_never_approves() {
    let source = guide("requested-budget: 100001\nbegin\n+ stone @ 0,0,0..100000,0,0\nend");
    let limited = compile(&source);
    assert_eq!(limited.operations, "100001");
    assert!(limited.guide.is_none());
    assert!(compile_with_budget(&source, 100001).guide.is_some());
    let huge = compile_with_budget(
        &guide(
            "begin\n+ stone @ -2147483648,-2147483648,-2147483648..2147483647,2147483647,2147483647\nend",
        ),
        u64::MAX,
    );
    assert_eq!(huge.operations, "79228162514264337593543950336");
    assert!(huge.guide.is_none());
}

#[test]
fn coordinates_have_precise_source_spans_and_no_partial_matches() {
    let source = guide("begin\ndescription: Place [stone] at @1,2,3. Inspect @4,2,4..0,0,0!\nend");
    let result = compile(&source);
    let tokens = &result.guide.unwrap().steps[0].description_tokens;
    assert_eq!(
        tokens
            .iter()
            .filter(|t| matches!(t, TextToken::Coordinate { .. }))
            .count(),
        2
    );
    for bad in [
        "@1,2",
        "@1,2,3..",
        "@1,2,3junk",
        "@1,2,3,4",
        "@2147483648,0,0",
        "@1,2,3...",
    ] {
        let source = guide(&format!("begin\ndescription: текст {bad}\nend"));
        let result = compile(&source);
        let error = result
            .diagnostics
            .iter()
            .find(|d| d.code == "coordinate-reference")
            .unwrap();
        assert_eq!((error.span.line, error.span.column), (4, 20));
        assert!(result.guide.is_none());
    }
    assert!(
        compile(&guide(
            "begin\ndescription: @mentions name@1,2,3 https://example.test/?p=(@1,2,3) \\@1,2\nend"
        ))
        .guide
        .is_some()
    );
}

#[test]
fn migration_preserves_literal_prose_slashes_and_original_validation() {
    for slashes in 0..4 {
        let source = format!(
            "\u{feff}mcguide 1\r\nminecraft: 26.3\r\nbegin\r\ndescription: Literal {}@1,2,3. and @1,2\r\n\\# [stone] @0,0,0\r\nend",
            "\\".repeat(slashes)
        );
        let old = compile(&source).guide.unwrap();
        let migrated = migrate(&source, DEFAULT_BUDGET);
        let converted = migrated.source.unwrap();
        assert!(converted.starts_with("\u{feff}mcguide 2\n"));
        assert!(!converted.ends_with('\n'));
        let new = migrated.compilation.guide.unwrap();
        fn visible(tokens: &[TextToken]) -> String {
            tokens
                .iter()
                .map(|t| match t {
                    TextToken::Text { text } => text.clone(),
                    TextToken::Reference { id, .. } => format!("[{id}]"),
                    TextToken::Coordinate { .. } => panic!("migration reinterpreted literal prose"),
                })
                .collect()
        }
        assert_eq!(
            visible(&old.steps[0].description_tokens),
            visible(&new.steps[0].description_tokens)
        );
        assert_eq!(
            migrate(&converted, DEFAULT_BUDGET).source.unwrap(),
            converted
        );
    }
    let invalid = "mcguide 1\nminecraft: 26.3\nbegin\n+ stone @ 0,0,0; 0,0,0\nend";
    assert!(migrate(invalid, DEFAULT_BUDGET).source.is_none());
}

#[test]
fn resource_peaks_merge_resolved_ids_before_counting_and_none_is_visual_only() {
    let source = guide(
        "begin\n+ placeholder:a @ 0,0,0..9,0,0\nend\nbegin\n- placeholder:a @ 0,0,0..9,0,0\n+ placeholder:b @ 0,0,0..9,0,0\nend",
    );
    let guide = compile(&source).guide.unwrap();
    let stone = ReaderChoice::Block {
        state: BlockState {
            id: "minecraft:stone".into(),
            properties: Default::default(),
        },
    };
    let choices = ReaderChoices::from([
        ("placeholder:a".into(), stone.clone()),
        ("placeholder:b".into(), stone),
    ]);
    let report = resource_summary(&guide, &choices, true).unwrap();
    assert_eq!(report.rows.len(), 1);
    assert_eq!(report.rows[0].quantity, 10);
    let report = resource_summary(&guide, &ReaderChoices::new(), false).unwrap();
    assert!(report.incomplete);
    assert_eq!(report.rows[0].id, "placeholder:b");
    let none = ReaderChoices::from([
        ("placeholder:a".into(), ReaderChoice::None),
        ("placeholder:b".into(), ReaderChoice::None),
    ]);
    assert!(
        resource_summary(&guide, &none, true)
            .unwrap()
            .rows
            .is_empty()
    );
    assert_eq!(guide.steps[1].removed.len(), 10);
    assert!(
        compile(&source.replace("- placeholder:a", "- stone"))
            .guide
            .is_none()
    );
}

#[test]
fn large_failures_report_counts_samples_and_a_bounded_group_list() {
    let result = compile(&guide("begin\n- stone @ 0,0,0..999,0,0\nend"));
    let diagnostic = result
        .diagnostics
        .iter()
        .find(|d| d.code == "missing-block")
        .unwrap();
    assert_eq!(diagnostic.count, 1000);
    assert_eq!(
        diagnostic.examples,
        vec![
            Position([0, 0, 0]),
            Position([1, 0, 0]),
            Position([2, 0, 0])
        ]
    );
    let changes = (0..120)
        .map(|x| format!("- stone @ {x},0,0\n"))
        .collect::<String>();
    let result = compile(&guide(&format!("begin\n{changes}end")));
    assert!(result.guide.is_none());
    assert_eq!(result.diagnostics.len(), 101);
    assert_eq!(
        result.diagnostics.last().unwrap().code,
        "diagnostic-summary"
    );
    assert!(
        result
            .diagnostics
            .last()
            .unwrap()
            .message
            .contains("20 additional diagnostic groups")
    );
}
