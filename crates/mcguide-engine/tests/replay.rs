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
