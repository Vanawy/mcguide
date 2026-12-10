use mcguide_core::*;
fn guide(steps: &str) -> CompiledGuide {
    let result = compile(&format!("mcguide 2\nminecraft: 26.3\n{steps}"));
    assert!(result.guide.is_some(), "{:?}", result.diagnostics);
    result.guide.unwrap()
}

#[test]
fn mob_registry_covers_mobs_and_excludes_players_decorations_and_projectiles() {
    for id in [
        "villager",
        "iron_golem",
        "creeper",
        "cow",
        "cod",
        "ender_dragon",
        "giant",
    ] {
        assert!(
            registry()
                .validate_marker(MarkerKind::Mob, &format!("minecraft:{id}"))
                .is_ok(),
            "{id}"
        );
    }
    for id in [
        "player",
        "armor_stand",
        "item",
        "arrow",
        "boat",
        "stone",
        "villager_spawn_egg",
        "not_a_mob",
    ] {
        assert!(
            registry()
                .validate_marker(MarkerKind::Mob, &format!("minecraft:{id}"))
                .is_err(),
            "{id}"
        );
    }
    assert!(
        registry()
            .catalog()
            .iter()
            .any(|entry| entry.kind == "mob" && entry.id == "minecraft:villager")
    );
}

#[test]
fn mobs_and_items_at_the_same_anchor_keep_independent_identity_and_quantities() {
    let g = guide(
        "begin\n+ water @ 0,0,0\n+ item cod * 2 @ 0,0,0\n+ mob cod * 3 @ 0,0,0; 0,0,0\n+ mob villager @ 0,0,0\nend\nbegin\n- mob cod * 2 @ 0,0,0\n+ mob cod @ 1,0,0\nend",
    );
    assert_eq!(g.steps[0].markers_added.len(), 3);
    assert_eq!(
        g.steps[0]
            .markers_added
            .iter()
            .find(|m| m.kind == MarkerKind::Mob && m.id == "minecraft:cod")
            .unwrap()
            .quantity,
        6
    );
    let rows = resource_summary(&g, &ReaderChoices::new(), true)
        .unwrap()
        .rows;
    assert!(
        rows.iter()
            .any(|r| r.kind == MaterialKind::Item && r.id == "minecraft:cod" && r.quantity == 2)
    );
    assert!(
        rows.iter()
            .any(|r| r.kind == MaterialKind::Mob && r.id == "minecraft:cod" && r.quantity == 6)
    );
    assert_eq!(g.marker_anchors.len(), 4);
}

#[test]
fn mob_stock_reuses_excluded_supply_without_turning_into_items_or_other_mobs() {
    let g = guide(
        "begin\nexclude-materials: true\n+ mob villager * 2 @ 0,0,0\nend\nbegin\n- mob villager * 2 @ 0,0,0\n+ mob villager * 2 @ 2,0,0\n+ item villager_spawn_egg @ 0,0,0\n+ mob zombie_villager @ 0,0,0\nend",
    );
    for temporary in [true, false] {
        let rows = resource_summary(&g, &ReaderChoices::new(), temporary)
            .unwrap()
            .rows;
        assert_eq!(rows.len(), 2);
        assert!(rows.iter().any(|r| r.kind == MaterialKind::Item
            && r.id == "minecraft:villager_spawn_egg"
            && r.quantity == 1));
        assert!(rows.iter().any(|r| r.kind == MaterialKind::Mob
            && r.id == "minecraft:zombie_villager"
            && r.quantity == 1));
    }
}

#[test]
fn mob_removal_cannot_consume_a_matching_item_or_same_step_addition() {
    for steps in [
        "begin\n+ item cod * 10 @ 0,0,0\n- mob cod @ 0,0,0\nend",
        "begin\n+ mob villager @ 0,0,0\n- mob villager @ 0,0,0\nend",
        "begin\n+ mob villager[profession=farmer] @ 0,0,0\nend",
        "begin\n+ mob villager * 0 @ 0,0,0\nend",
    ] {
        assert!(
            compile(&format!("mcguide 2\nminecraft: 26.3\n{steps}"))
                .guide
                .is_none(),
            "{steps}"
        );
    }
    assert!(
        compile("mcguide 1\nminecraft: 26.3\nbegin\n+ mob villager @ 0,0,0\nend")
            .guide
            .is_none()
    );
}

#[test]
fn explicit_mob_prose_references_do_not_change_bare_item_resolution() {
    let g = guide("begin\ntitle: [mob:villager], [mob:minecraft:cod], [cod], [mob:not_real]\nend");
    let refs: Vec<_> = g.steps[0]
        .title_tokens
        .iter()
        .filter_map(|token| {
            if let TextToken::Reference {
                id, kind, known, ..
            } = token
            {
                Some((id.as_str(), kind.as_str(), *known))
            } else {
                None
            }
        })
        .collect();
    assert_eq!(
        refs,
        [
            ("minecraft:villager", "mob", true),
            ("minecraft:cod", "mob", true),
            ("minecraft:cod", "item", true),
            ("minecraft:not_real", "unknown", false)
        ]
    );
}
