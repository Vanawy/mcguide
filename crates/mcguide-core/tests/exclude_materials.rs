use mcguide_core::*;

fn document(steps: &[(bool, &str)]) -> String {
    let mut source = "mcguide 2\nminecraft: 26.3\n".to_string();
    for (excluded, body) in steps {
        source.push_str(&format!(
            "begin\nexclude-materials: {excluded}\n{body}\nend\n"
        ));
    }
    source
}
fn compiled(steps: &[(bool, &str)]) -> CompiledGuide {
    let result = compile(&document(steps));
    assert!(result.guide.is_some(), "{:?}", result.diagnostics);
    result.guide.unwrap()
}
fn quantities(
    guide: &CompiledGuide,
    choices: &ReaderChoices,
    temporary: bool,
) -> Vec<(String, u64)> {
    resource_summary(guide, choices, temporary)
        .unwrap()
        .rows
        .into_iter()
        .map(|r| (r.id, r.quantity))
        .collect()
}
fn expect(steps: &[(bool, &str)], whole: &[(&str, u64)], final_build: &[(&str, u64)]) {
    let guide = compiled(steps);
    for (temporary, expected) in [(true, whole), (false, final_build)] {
        let expected = expected
            .iter()
            .map(|(id, n)| (format!("minecraft:{id}"), *n))
            .collect::<Vec<_>>();
        assert_eq!(
            quantities(&guide, &ReaderChoices::new(), temporary),
            expected,
            "{temporary}: {}",
            document(steps)
        );
    }
}
fn block(id: &str) -> ReaderChoice {
    ReaderChoice::Block {
        state: BlockState {
            id: format!("minecraft:{id}"),
            properties: Default::default(),
        },
    }
}

#[test]
fn field_validation_and_description_boundaries_preserve_legacy_prose() {
    let source = document(&[(true, "+ stone @ 0,0,0"), (false, "")]);
    let guide = compile(&source).guide.unwrap();
    assert!(guide.steps[0].exclude_materials);
    assert!(!guide.steps[1].exclude_materials);
    let default = compile("mcguide 2\nminecraft: 26.3\nbegin\nend")
        .guide
        .unwrap();
    assert!(!default.steps[0].exclude_materials);
    for value in ["True", "1", "", "yes", "true # comment"] {
        let invalid = compile(&source.replacen(
            "exclude-materials: true",
            &format!("exclude-materials: {value}"),
            1,
        ));
        assert!(invalid.guide.is_none());
        let issue = invalid
            .diagnostics
            .iter()
            .find(|d| d.code == "exclude-materials-value")
            .unwrap();
        assert_eq!(issue.span.line, 4);
    }
    let duplicate = compile(&source.replacen(
        "exclude-materials: true",
        "exclude-materials: false\nexclude-materials: true",
        1,
    ));
    assert!(duplicate.guide.is_none());
    assert!(
        duplicate
            .diagnostics
            .iter()
            .any(|d| d.code == "duplicate-exclude-materials")
    );
    assert!(
        compile(&source.replace("mcguide 2", "mcguide 1"))
            .guide
            .is_none()
    );
    assert!(
        compile("mcguide 2\nminecraft: 26.3\nexclude-materials: true\nbegin\nend")
            .guide
            .is_none()
    );
    let prose = "mcguide 1\nminecraft: 26.3\nbegin\ndescription:\nexclude-materials: true\nend";
    let migrated = migrate(prose, DEFAULT_BUDGET);
    let guide = migrated.compilation.guide.unwrap();
    assert_eq!(guide.steps[0].description, "exclude-materials: true");
    assert!(!guide.steps[0].exclude_materials);
}

#[test]
fn chronological_supply_reuse_and_final_credit_match_the_contract() {
    expect(
        &[
            (true, "+ stone @ 0,0,0..9,0,0"),
            (false, "- stone @ 0,0,0..9,0,0\n+ stone @ 0,1,0..9,1,0"),
        ],
        &[],
        &[],
    );
    // Later excluded placements consume purchased stock, without retroactive credit.
    expect(
        &[
            (false, "+ stone @ 0,0,0..9,0,0"),
            (true, "- stone @ 0,0,0..9,0,0\n+ stone @ 0,1,0..9,1,0"),
        ],
        &[("stone", 10)],
        &[("stone", 10)],
    );
    expect(
        &[
            (true, "+ stone @ 0,0,0..9,0,0"),
            (true, "- stone @ 0,0,0..9,0,0\n+ stone @ 0,1,0..9,1,0"),
            (false, "+ stone @ 0,2,0..9,2,0"),
        ],
        &[("stone", 10)],
        &[("stone", 10)],
    );
    expect(
        &[
            (true, "+ stone @ 0,0,0..9,0,0"),
            (false, "+ stone @ 0,1,0..9,1,0"),
            (false, "- stone @ 0,0,0..9,0,0"),
        ],
        &[("stone", 10)],
        &[],
    );
    expect(
        &[
            (false, "+ stone @ 0,0,0..9,0,0"),
            (true, "+ stone @ 0,1,0..9,1,0"),
            (false, "- stone @ 0,1,0..9,1,0"),
        ],
        &[("stone", 10)],
        &[],
    );
    expect(
        &[
            (false, "+ stone @ 0,0,0..9,0,0"),
            (true, "- stone @ 0,0,0..9,0,0\n+ dirt @ 0,0,0..9,0,0"),
        ],
        &[("stone", 10)],
        &[],
    );
    // Exclusion is step-local; an instruction-only flag supplies no stock.
    expect(
        &[
            (true, "description: Already prepared"),
            (false, "+ stone @ 0,0,0"),
        ],
        &[("stone", 1)],
        &[("stone", 1)],
    );
    // Ordinary guides retain peak/final counting and temporary excess disappears.
    expect(
        &[
            (false, "+ stone @ 0,0,0..99,0,0"),
            (false, "- stone @ 20,0,0..99,0,0"),
        ],
        &[("stone", 100)],
        &[("stone", 20)],
    );
}

#[test]
fn replacements_coalescing_and_replay_stay_logical() {
    let guide = compiled(&[
        (true, "+ oak_log[axis=x] @ 0,0,0..2,0,0;1,0,0"),
        (
            false,
            "+ oak_log[axis=z] @ 0,0,0..2,0,0\n- oak_log @ 0,0,0..2,0,0",
        ),
    ]);
    assert_eq!(guide.steps[0].added.len(), 3);
    assert_eq!(guide.steps[1].removed[0].state.properties["axis"], "x");
    assert_eq!(guide.steps[1].added[0].state.properties["axis"], "z");
    assert!(quantities(&guide, &ReaderChoices::new(), true).is_empty());
    let invalid = compile(&document(&[
        (true, "+ stone @ 0,0,0"),
        (true, "+ stone @ 0,0,0"),
    ]));
    assert!(
        invalid.guide.is_none(),
        "Exclusion must not bypass occupancy"
    );
}

#[test]
fn placeholders_share_only_resolved_stock_and_none_never_supplies_blocks() {
    let guide = compiled(&[
        (true, "+ placeholder:roof @ 0,0,0..9,0,0"),
        (
            false,
            "- placeholder:roof @ 0,0,0..9,0,0\n+ placeholder:walls @ 0,1,0..9,1,0",
        ),
    ]);
    let choices = ReaderChoices::from([
        ("placeholder:roof".into(), block("stone")),
        ("placeholder:walls".into(), block("stone")),
    ]);
    assert!(quantities(&guide, &choices, true).is_empty());
    let mut different = choices.clone();
    different.insert("placeholder:roof".into(), block("dirt"));
    assert_eq!(
        quantities(&guide, &different, true),
        [("minecraft:stone".into(), 10)]
    );
    different.insert("placeholder:roof".into(), ReaderChoice::None);
    assert_eq!(
        quantities(&guide, &different, true),
        [("minecraft:stone".into(), 10)]
    );
    assert_eq!(guide.steps[1].removed[0].state.id, "placeholder:roof");
}

#[test]
fn zero_cost_unassigned_supply_is_incomplete_only_when_it_can_change_counts() {
    let guide = compiled(&[
        (true, "+ placeholder:roof @ 0,0,0..9,0,0"),
        (
            false,
            "- placeholder:roof @ 0,0,0..9,0,0\n+ stone @ 0,1,0..9,1,0",
        ),
    ]);
    for temporary in [true, false] {
        let report = resource_summary(&guide, &ReaderChoices::new(), temporary).unwrap();
        assert!(report.incomplete);
        assert_eq!(report.rows.len(), 1);
        assert_eq!(report.rows[0].quantity, 10);
        assert_eq!(report.unassigned_supplies.len(), 1);
        assert_eq!(report.unassigned_supplies[0].id, "placeholder:roof");
        let choice = ReaderChoices::from([("placeholder:roof".into(), block("stone"))]);
        let resolved = resource_summary(&guide, &choice, temporary).unwrap();
        assert!(!resolved.incomplete);
        assert!(resolved.rows.is_empty());
        assert!(resolved.unassigned_supplies.is_empty());
    }
    let permanent = compiled(&[
        (true, "+ placeholder:roof @ 0,0,0..9,0,0"),
        (false, "+ stone @ 0,1,0..9,1,0"),
    ]);
    for temporary in [true, false] {
        let report = resource_summary(&permanent, &ReaderChoices::new(), temporary).unwrap();
        assert!(!report.incomplete);
        assert!(report.unassigned_supplies.is_empty());
    }
    // In final-only mode a mapping can also turn previously purchased temporary
    // stock into retained stock; provisional zero must not claim completeness.
    let history = compiled(&[
        (false, "+ stone @ 0,0,0..9,0,0"),
        (false, "- stone @ 0,0,0..9,0,0"),
        (true, "+ placeholder:roof @ 0,1,0..9,1,0"),
    ]);
    let whole = resource_summary(&history, &ReaderChoices::new(), true).unwrap();
    let final_build = resource_summary(&history, &ReaderChoices::new(), false).unwrap();
    assert!(!whole.incomplete);
    assert!(final_build.rows.is_empty());
    assert!(final_build.incomplete);
    let choice = ReaderChoices::from([("placeholder:roof".into(), block("stone"))]);
    assert_eq!(
        quantities(&history, &choice, false),
        [("minecraft:stone".into(), 10)]
    );
}

#[test]
fn several_unassigned_supplies_cannot_claim_pairwise_completeness() {
    // Each unknown sharing stone in isolation leaves the requirement at one;
    // sharing both reduces it to zero. This exercises a three-way interaction.
    let ids = ["placeholder:roof", "placeholder:walls", "stone"];
    let lives = [[1, 0, 1, 2, 2], [2, 2, 1, 1, 1], [1, 2, 2, 0, 1]];
    let excluded = [true, false, false, true, true];
    let mut source = "mcguide 2\nminecraft: 26.3\n".to_string();
    for (step, flag) in excluded.iter().enumerate() {
        source.push_str(&format!("begin\nexclude-materials: {flag}\n"));
        for (row, id) in ids.iter().enumerate() {
            let before = if step == 0 { 0 } else { lives[row][step - 1] };
            let after = lives[row][step];
            for x in after..before {
                source.push_str(&format!("- {id} @ {x},{row},0\n"));
            }
            for x in before..after {
                source.push_str(&format!("+ {id} @ {x},{row},0\n"));
            }
        }
        source.push_str("end\n");
    }
    let guide = compile(&source).guide.unwrap();
    let provisional = resource_summary(&guide, &ReaderChoices::new(), true).unwrap();
    assert!(provisional.incomplete);
    assert_eq!(provisional.unassigned_supplies.len(), 2);
    assert_eq!(provisional.rows[0].quantity, 1);
    let both = ReaderChoices::from([
        ("placeholder:roof".into(), block("stone")),
        ("placeholder:walls".into(), block("stone")),
    ]);
    assert!(quantities(&guide, &both, true).is_empty());
}

#[test]
fn removed_unassigned_purchased_stock_can_affect_later_final_supply_credit() {
    let guide = compiled(&[
        (false, "+ placeholder:temporary @ 0,0,0"),
        (false, "- placeholder:temporary @ 0,0,0"),
        (true, "+ stone @ 0,1,0"),
    ]);
    let report = resource_summary(&guide, &ReaderChoices::new(), false).unwrap();
    assert!(report.rows.is_empty());
    assert!(report.incomplete);
    assert_eq!(report.unassigned_supplies[0].id, "placeholder:temporary");
    let choices = ReaderChoices::from([("placeholder:temporary".into(), block("stone"))]);
    assert_eq!(
        quantities(&guide, &choices, false),
        [("minecraft:stone".into(), 1)]
    );
}

#[test]
fn entirely_supplied_guides_have_no_requirements_for_any_unassigned_pool() {
    let mut additions = String::new();
    let mut removals = String::new();
    for i in 0..500 {
        additions.push_str(&format!("+ placeholder:supply_{i} @ {i},0,0\n"));
        removals.push_str(&format!("- placeholder:supply_{i} @ {i},0,0\n"));
    }
    let guide = compiled(&[(true, &additions), (true, &removals)]);
    for temporary in [true, false] {
        let report = resource_summary(&guide, &ReaderChoices::new(), temporary).unwrap();
        assert!(report.rows.is_empty());
        assert!(report.unassigned_supplies.is_empty());
        assert!(!report.incomplete);
    }
}
