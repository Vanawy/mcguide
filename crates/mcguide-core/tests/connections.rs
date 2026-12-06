use mcguide_core::{
    BlockState, PlacedBlock, Position, RenderStates, compile, infer_wire, registry,
    resolve_connections,
};
use std::collections::BTreeMap;

fn block(id: &str, pos: [i32; 3], properties: &[(&str, &str)]) -> PlacedBlock {
    PlacedBlock {
        pos: Position(pos),
        state: registry().normalize(&BlockState {
            id: format!("minecraft:{id}"),
            properties: properties
                .iter()
                .map(|(key, value)| ((*key).into(), (*value).into()))
                .collect(),
        }),
    }
}
fn wire(pos: [i32; 3]) -> PlacedBlock {
    block("redstone_wire", pos, &[])
}
fn shape(blocks: &[PlacedBlock], pos: [i32; 3]) -> BlockState {
    let world: BTreeMap<_, _> = blocks
        .iter()
        .map(|block| (block.pos, &block.state))
        .collect();
    infer_wire(Position(pos), world[&Position(pos)], |p| {
        world.get(&p).copied()
    })
}
fn sides(state: &BlockState) -> Vec<&str> {
    ["north", "east", "south", "west"]
        .iter()
        .map(|key| state.properties[*key].as_str())
        .collect()
}

#[test]
fn placement_cross_lines_corners_and_power_preserve_logical_intent() {
    let origin = wire([0, 0, 0]);
    assert_eq!(origin.state.properties.len(), 1);
    assert_eq!(origin.state.properties["power"], "0");
    assert_eq!(
        sides(&shape(std::slice::from_ref(&origin), [0, 0, 0])),
        ["side"; 4]
    );
    assert_eq!(
        sides(&shape(&[origin.clone(), wire([1, 0, 0])], [0, 0, 0])),
        ["none", "side", "none", "side"]
    );
    assert_eq!(
        sides(&shape(
            &[origin.clone(), wire([1, 0, 0]), wire([0, 0, -1])],
            [0, 0, 0]
        )),
        ["side", "side", "none", "none"]
    );
    let powered = block("redstone_block", [1, 0, 0], &[]);
    assert_eq!(
        shape(&[origin.clone(), powered], [0, 0, 0]).properties["power"],
        "0"
    );
    let explicit = block(
        "redstone_wire",
        [0, 0, 0],
        &[("power", "15"), ("east", "none")],
    );
    let rendered = shape(&[explicit, wire([1, 0, 0])], [0, 0, 0]);
    assert_eq!(rendered.properties["east"], "none");
    assert_eq!(rendered.properties["power"], "15");
    let dot = block(
        "redstone_wire",
        [0, 0, 0],
        &[
            ("north", "none"),
            ("east", "none"),
            ("south", "none"),
            ("west", "none"),
        ],
    );
    assert_eq!(
        sides(&shape(&[dot, wire([1, 0, 0])], [0, 0, 0])),
        ["none"; 4]
    );
    assert_eq!(
        origin.state.properties.len(),
        1,
        "Projection must not normalize inferred directions into logical history"
    );
}

#[test]
fn directional_components_and_exact_static_support_traits() {
    for (id, facing, expected) in [
        ("repeater", "east", "side"),
        ("repeater", "west", "side"),
        ("repeater", "north", "none"),
        ("observer", "east", "side"),
        ("observer", "west", "none"),
        ("comparator", "north", "side"),
    ] {
        let state = shape(
            &[
                wire([0, 0, 0]),
                wire([0, 0, -1]),
                block(id, [1, 0, 0], &[("facing", facing)]),
            ],
            [0, 0, 0],
        );
        assert_eq!(state.properties["east"], expected, "{id} facing {facing}");
    }
    for (id, properties, expected) in [
        ("stone", vec![], "up"),
        ("glass", vec![], "up"),
        ("oak_slab", vec![("type", "top")], "side"),
        ("oak_slab", vec![("type", "bottom")], "none"),
        ("hopper", vec![], "side"),
        ("oak_trapdoor", vec![], "side"),
    ] {
        let blocks = [
            wire([0, 0, 0]),
            wire([0, 0, -1]),
            block(id, [1, 0, 0], &properties),
            wire([1, 1, 0]),
        ];
        assert_eq!(
            shape(&blocks, [0, 0, 0]).properties["east"],
            expected,
            "Upward neighbor on {id}"
        );
    }
    let mut blocks = vec![
        wire([0, 0, 0]),
        wire([0, 0, -1]),
        block("stone", [1, 0, 0], &[]),
        wire([1, 1, 0]),
    ];
    blocks.push(block("stone", [0, 1, 0], &[]));
    assert_eq!(shape(&blocks, [0, 0, 0]).properties["east"], "none");
    blocks.pop();
    blocks.push(block("glass", [0, 1, 0], &[]));
    assert_eq!(shape(&blocks, [0, 0, 0]).properties["east"], "up");
    let mut descending = vec![wire([0, 0, 0]), wire([0, 0, -1]), wire([1, -1, 0])];
    assert_eq!(shape(&descending, [0, 0, 0]).properties["east"], "side");
    descending.push(block("stone", [1, 0, 0], &[]));
    assert_eq!(shape(&descending, [0, 0, 0]).properties["east"], "none");
}

#[test]
fn ghosts_use_pre_step_neighbors_and_automatic_guards_can_match() {
    let origin = wire([0, 0, 0]);
    let removed = vec![origin.clone(), wire([0, 0, -1]), wire([1, 0, 0])];
    let projection = resolve_connections(RenderStates {
        blocks: vec![],
        added: vec![],
        removed,
    });
    assert_eq!(
        sides(&projection.removed[0].state),
        ["side", "side", "none", "none"]
    );
    let source = "mcguide 2\nminecraft: 26.3\nbegin\n+ redstone_wire @ 0,0,0;1,0,0\nend\nbegin\n- redstone_wire[east=side,north=none] @ 0,0,0\nend";
    let result = compile(source);
    assert!(result.guide.is_some(), "{:?}", result.diagnostics);
    let guide = result.guide.unwrap();
    assert_eq!(guide.steps[0].added[0].state.properties.len(), 1);
    assert_eq!(guide.steps[1].removed[0].state.properties.len(), 1);
    assert!(
        compile(&source.replace("east=side", "east=up"))
            .guide
            .is_none()
    );
    let edge = wire([i32::MAX, i32::MIN, 0]);
    assert_eq!(sides(&shape(&[edge], [i32::MAX, i32::MIN, 0])), ["side"; 4]);
}
