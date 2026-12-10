use mcguide_core::*;

fn source(steps: &str) -> String {
    format!("mcguide 2\nminecraft: 26.3\n{steps}")
}
fn guide(steps: &str) -> CompiledGuide {
    let result = compile(&source(steps));
    assert!(result.guide.is_some(), "{:?}", result.diagnostics);
    result.guide.unwrap()
}
fn required(steps: &str, temporary: bool) -> Vec<(MaterialKind, String, u64)> {
    resource_summary(&guide(steps), &ReaderChoices::new(), temporary)
        .unwrap()
        .rows
        .into_iter()
        .map(|r| (r.kind, r.id, r.quantity))
        .collect()
}
fn buckets(n: u64) -> Vec<(MaterialKind, String, u64)> {
    if n == 0 {
        vec![]
    } else {
        vec![(MaterialKind::Item, "minecraft:water_bucket".into(), n)]
    }
}

#[test]
fn ranges_and_repeated_occurrences_preserve_all_item_units_beside_blocks() {
    let result = compile(&source(
        "begin\n+ water @ 0,0,0..1,0,0\n+ item water_bucket * 2 @ 0,0,0..1,0,0; 1,0,0\n+ item water_bucket @ 0,0,0\n+ item bucket @ 0,0,0\nend",
    ));
    assert!(result.diagnostics.is_empty(), "{:?}", result.diagnostics);
    assert_eq!(result.operations, "10");
    let g = result.guide.unwrap();
    assert_eq!(g.steps[0].added.len(), 2);
    let quantities: Vec<_> = g.steps[0]
        .markers_added
        .iter()
        .map(|i| (i.pos.0, i.id.as_str(), i.quantity))
        .collect();
    assert_eq!(
        quantities,
        [
            ([0, 0, 0], "minecraft:bucket", 1),
            ([0, 0, 0], "minecraft:water_bucket", 3),
            ([1, 0, 0], "minecraft:water_bucket", 4)
        ]
    );
    assert_eq!(g.marker_anchors.len(), 3);
}

#[test]
fn removals_use_pre_step_counts_and_mixed_failures_reject_the_guide() {
    let g = guide(
        "begin\n+ item water_bucket * 3 @ 0,0,0\nend\nbegin\n+ item water_bucket * 4 @ 0,0,0\n- item water_bucket @ 0,0,0; 0,0,0\nend",
    );
    assert_eq!(g.steps[1].markers_removed[0].quantity, 2);
    assert_eq!(g.steps[1].markers_added[0].quantity, 4);
    for steps in [
        "begin\n+ item water_bucket @ 0,0,0\n- item water_bucket @ 0,0,0\nend",
        "begin\n+ item bucket @ 0,0,0\nend\nbegin\n+ item bucket * 10 @ 0,0,0\n- item bucket * 2 @ 0,0,0\n+ stone @ 0,0,0\nend",
        "begin\n+ stone @ 0,0,0\nend\nbegin\n+ stone @ 0,0,0\n+ item bucket @ 0,0,0\nend",
    ] {
        assert!(compile(&source(steps)).guide.is_none(), "{steps}");
    }
}

#[test]
fn invalid_item_syntax_ids_and_version_do_not_enter_replay() {
    for change in [
        "+ item not_a_real_item @ 0,0,0",
        "+ item water @ 0,0,0",
        "+ item placeholder:roof @ 0,0,0",
        "+ item bucket[foo=bar] @ 0,0,0",
        "+ item bucket * 0 @ 0,0,0",
        "+ item bucket * -1 @ 0,0,0",
        "+ item bucket * +1 @ 0,0,0",
        "+ item bucket * 1.5 @ 0,0,0",
        "+ item bucket * 18446744073709551616 @ 0,0,0",
        "+ item bucket * 2 * 3 @ 0,0,0",
    ] {
        assert!(
            compile(&source(&format!("begin\n{change}\nend")))
                .guide
                .is_none(),
            "{change}"
        );
    }
    let old = "mcguide 1\nminecraft: 26.3\nbegin\n+ item bucket @ 0,0,0\nend";
    assert!(compile(old).guide.is_none());
    assert!(migrate(old, DEFAULT_BUDGET).source.is_none());
}

#[test]
fn unit_budget_preflight_precedes_expansion_and_preserves_large_exact_counts() {
    let text = source("requested-budget: 200000\nbegin\n+ item bucket * 100001 @ 0,0,0\nend");
    let result = compile(&text);
    assert!(result.guide.is_none());
    assert_eq!(result.operations, "100001");
    assert!(
        result
            .diagnostics
            .iter()
            .any(|d| d.code == "operation-budget")
    );
    assert_eq!(
        compile_with_budget(&text, 100001).guide.unwrap().steps[0].markers_added[0].quantity,
        100001
    );
    let huge = source(
        "begin\n+ item bucket * 18446744073709551615 @ -2147483648,-2147483648,-2147483648..2147483647,2147483647,2147483647\nend",
    );
    assert!(
        compile(&huge)
            .diagnostics
            .iter()
            .any(|d| d.code == "operation-overflow")
    );
    let compact = compile_with_budget(
        &source("begin\n+ item bucket * 18446744073709551615 @ 0,0,0\nend"),
        u64::MAX,
    )
    .guide
    .unwrap();
    assert_eq!(compact.steps[0].markers_added.len(), 1);
    assert_eq!(
        resource_summary(&compact, &ReaderChoices::new(), true)
            .unwrap()
            .rows[0]
            .quantity,
        u64::MAX
    );
}

#[test]
fn reuse_exclusion_and_final_only_follow_the_same_stock_policy_for_items() {
    for (steps, whole, final_count) in [
        (
            "begin\n+ item water_bucket * 2 @ 0,0,0\nend\nbegin\n- item water_bucket * 2 @ 0,0,0\n+ item water_bucket * 2 @ 1,0,0\nend",
            2,
            2,
        ),
        (
            "begin\n+ item water_bucket * 2 @ 0,0,0\nend\nbegin\n- item water_bucket * 2 @ 0,0,0\nend",
            2,
            0,
        ),
        (
            "begin\nexclude-materials: true\n+ item water_bucket * 2 @ 0,0,0\nend\nbegin\n- item water_bucket * 2 @ 0,0,0\n+ item water_bucket * 2 @ 1,0,0\nend",
            0,
            0,
        ),
        (
            "begin\n+ item water_bucket * 2 @ 0,0,0\nend\nbegin\nexclude-materials: true\n- item water_bucket * 2 @ 0,0,0\n+ item water_bucket * 2 @ 1,0,0\nend",
            2,
            2,
        ),
        (
            "begin\nexclude-materials: true\n+ item water_bucket * 2 @ 0,0,0\nend\nbegin\n+ item water_bucket * 2 @ 1,0,0\nend\nbegin\n- item water_bucket * 2 @ 0,0,0\nend",
            2,
            0,
        ),
    ] {
        assert_eq!(required(steps, true), buckets(whole));
        assert_eq!(required(steps, false), buckets(final_count));
    }
}

#[test]
fn item_and_block_stock_never_convert_or_share_even_for_matching_ids() {
    let steps = "begin\nexclude-materials: true\n+ item stone * 9 @ 0,0,0\nend\nbegin\n- item stone * 9 @ 0,0,0\n+ stone @ 0,0,0..2,0,0\n+ item stone * 2 @ 0,0,0\nend";
    assert_eq!(
        required(steps, true),
        [(MaterialKind::Block, "minecraft:stone".into(), 3)]
    );
    let steps = "begin\n+ stone @ 0,0,0..2,0,0\n+ item stone * 2 @ 0,0,0\nend";
    assert_eq!(
        required(steps, false),
        [
            (MaterialKind::Block, "minecraft:stone".into(), 3),
            (MaterialKind::Item, "minecraft:stone".into(), 2)
        ]
    );
}

#[test]
fn item_demands_cannot_make_unassigned_block_supply_relevant() {
    let g = guide(
        "begin\nexclude-materials: true\n+ placeholder:roof @ 0,0,0\nend\nbegin\n- placeholder:roof @ 0,0,0\n+ item stone @ 0,0,0\nend",
    );
    let summary = resource_summary(&g, &ReaderChoices::new(), true).unwrap();
    assert!(!summary.incomplete);
    assert!(summary.unassigned_supplies.is_empty());
    assert_eq!(summary.rows[0].kind, MaterialKind::Item);
}
