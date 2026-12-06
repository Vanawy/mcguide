use mcguide_core::compile;
use mcguide_engine::{create_world, select_step, snapshot};

#[test]
fn direct_scrubbing_and_reverse_replay_produce_identical_snapshots() {
    let source = include_str!("../../../.agents/skills/mcguide/assets/example.mcguide");
    let guide = compile(source).guide.unwrap();
    let mut direct = create_world(guide.clone());
    select_step(&mut direct, 1).unwrap();
    let expected = snapshot(&mut direct).unwrap();
    let mut scrubbed = create_world(guide);
    select_step(&mut scrubbed, 3).unwrap();
    assert_eq!(snapshot(&mut scrubbed).unwrap().blocks.len(), 4);
    select_step(&mut scrubbed, 1).unwrap();
    let actual = snapshot(&mut scrubbed).unwrap();
    assert_eq!(actual.blocks.len(), expected.blocks.len());
    for (actual, expected) in actual.blocks.iter().zip(&expected.blocks) {
        assert_eq!(actual.pos, expected.pos);
        assert_eq!(actual.state, expected.state);
    }
    assert!(select_step(&mut scrubbed, 99).is_err());
    assert_eq!(snapshot(&mut scrubbed).unwrap().step, 1);
}

#[test]
fn material_summaries_merge_states_but_preserve_operations_and_placeholder_roles() {
    let guide = compile("mcguide 2\nminecraft: 26.3\nbegin\n+ redstone_wire[power=1] @ 0,1,0\n+ redstone_wire[power=4] @ 1,1,0\n+ oak_stairs[facing=north] @ 3,1,0\n+ oak_stairs[facing=south] @ 4,1,0\n+ placeholder:roof @ 5,1,0\n+ placeholder:floor @ 6,1,0\nend\nbegin\n- redstone_wire @ 1,1,0\n+ redstone_wire[power=7] @ 2,1,0\nend").guide.unwrap();
    let mut world = create_world(guide);
    select_step(&mut world, 0).unwrap();
    let first = snapshot(&mut world).unwrap();
    assert_eq!(first.changes.len(), 4);
    for id in ["minecraft:redstone_wire", "minecraft:oak_stairs"] {
        let row = first.changes.iter().find(|row| row.id == id).unwrap();
        assert_eq!(row.count, 2);
        assert_eq!(row.variants.len(), 2);
        assert_eq!(
            row.variants
                .iter()
                .map(|variant| variant.positions.len())
                .sum::<usize>(),
            row.count
        );
    }
    let wires = first
        .changes
        .iter()
        .find(|row| row.id == "minecraft:redstone_wire")
        .unwrap();
    assert!(
        wires
            .variants
            .iter()
            .all(|variant| variant.automatic_connections)
    );
    let powers: Vec<_> = wires
        .variants
        .iter()
        .map(|variant| variant.state.properties["power"].as_str())
        .collect();
    assert_eq!(powers, ["1", "4"]);
    select_step(&mut world, 1).unwrap();
    let second = snapshot(&mut world).unwrap();
    assert_eq!(second.changes.len(), 2);
    assert_eq!(
        second
            .changes
            .iter()
            .map(|row| row.operation)
            .collect::<Vec<_>>(),
        ["add", "remove"]
    );
    assert!(second.changes.iter().all(|row| row.count == 1));
}

#[test]
fn reader_projection_resolves_choices_before_connections_without_mutating_logical_replay() {
    use mcguide_core::{BlockState, ReaderChoice, ReaderChoices};
    use mcguide_engine::reader_snapshot;
    let guide = compile("mcguide 2\nminecraft: 26.3\nbegin\n+ redstone_wire @ 0,0,0;0,0,-1\n+ placeholder:neighbor @ 1,0,0\n+ placeholder:hidden @ 8,0,0\nend\nbegin\n- redstone_wire @ 0,0,0;0,0,-1\n- placeholder:neighbor @ 1,0,0\nend").guide.unwrap();
    let mut world = create_world(guide);
    let mut choices = ReaderChoices::from([
        (
            "placeholder:neighbor".into(),
            ReaderChoice::Block {
                state: BlockState {
                    id: "minecraft:redstone_wire".into(),
                    properties: Default::default(),
                },
            },
        ),
        ("placeholder:hidden".into(), ReaderChoice::None),
    ]);
    select_step(&mut world, 0).unwrap();
    let rendered = reader_snapshot(&mut world, &choices).unwrap().unwrap();
    assert_eq!(rendered.blocks.len(), 3);
    let origin = rendered
        .blocks
        .iter()
        .find(|block| block.pos.0 == [0, 0, 0])
        .unwrap();
    assert_eq!(origin.state.properties["east"], "side");
    assert_eq!(origin.state.properties["north"], "side");
    assert_eq!(origin.state.properties["south"], "none");
    assert_eq!(
        rendered
            .changes
            .iter()
            .find(|row| row.id == "placeholder:hidden")
            .unwrap()
            .count,
        1
    );
    choices.insert("placeholder:neighbor".into(), ReaderChoice::None);
    let hidden = reader_snapshot(&mut world, &choices).unwrap().unwrap();
    assert_eq!(hidden.blocks.len(), 2);
    assert_eq!(
        hidden
            .blocks
            .iter()
            .find(|block| block.pos.0 == [0, 0, 0])
            .unwrap()
            .state
            .properties["east"],
        "none"
    );
    let logical = snapshot(&mut world).unwrap();
    assert_eq!(logical.blocks.len(), 4);
    assert!(
        logical
            .blocks
            .iter()
            .any(|block| block.state.id == "placeholder:neighbor")
    );
    assert!(
        logical
            .blocks
            .iter()
            .filter(|block| block.state.id == "minecraft:redstone_wire")
            .all(|block| !block.state.properties.contains_key("east"))
    );

    choices.insert(
        "placeholder:neighbor".into(),
        ReaderChoice::Block {
            state: BlockState {
                id: "minecraft:redstone_wire".into(),
                properties: Default::default(),
            },
        },
    );
    select_step(&mut world, 1).unwrap();
    let removed = reader_snapshot(&mut world, &choices).unwrap().unwrap();
    assert!(removed.blocks.is_empty());
    assert_eq!(
        removed
            .removed
            .iter()
            .find(|block| block.pos.0 == [0, 0, 0])
            .unwrap()
            .state
            .properties["east"],
        "side"
    );
    select_step(&mut world, 0).unwrap();
    assert_eq!(snapshot(&mut world).unwrap().blocks.len(), 4);
}
