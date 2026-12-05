//! Standalone ECS: one entity per occupied position, reversible guide deltas.
use bevy_ecs::prelude::*;
use mcguide_core::{BlockState, CompiledGuide, PlacedBlock, Position};
use serde::Serialize;
use std::{
    collections::{BTreeMap, HashMap},
    sync::Arc,
};

pub type EcsWorld = World;

#[derive(Component)]
pub struct BlockPosition(pub Position);
#[derive(Component)]
pub struct Block(pub BlockState);
#[derive(Resource)]
pub struct Guide(pub Arc<CompiledGuide>);
#[derive(Resource, Default)]
struct PositionIndex(HashMap<Position, Entity>);
#[derive(Resource, Default)]
pub struct Selection(pub Option<usize>);
#[derive(Resource)]
struct RequestedStep(usize);

#[derive(Serialize)]
pub struct MaterialChange {
    pub operation: &'static str,
    pub state: BlockState,
    pub positions: Vec<Position>,
}

#[derive(Serialize)]
pub struct Snapshot {
    pub step: usize,
    pub blocks: Vec<PlacedBlock>,
    pub added: Vec<PlacedBlock>,
    pub removed: Vec<PlacedBlock>,
    pub changes: Vec<MaterialChange>,
    pub bounds: Option<[[i32; 3]; 2]>,
}

pub fn create_world(guide: CompiledGuide) -> World {
    let mut world = World::new();
    world.insert_resource(Guide(Arc::new(guide)));
    world.insert_resource(PositionIndex::default());
    world.insert_resource(Selection::default());
    world
}

pub fn select_step(world: &mut World, index: usize) -> Result<(), String> {
    let count = world.resource::<Guide>().0.steps.len();
    if index >= count {
        return Err(format!(
            "Step {} does not exist; this guide has {count} steps.",
            index + 1
        ));
    }
    world.insert_resource(RequestedStep(index));
    let mut schedule = Schedule::default();
    schedule.add_systems(apply_selection);
    schedule.run(world);
    Ok(())
}

/// Exclusive system keeps the position index and entities in sync atomically.
fn apply_selection(world: &mut World) {
    let target = world.remove_resource::<RequestedStep>().unwrap().0;
    let current = world.resource::<Selection>().0;
    let guide = world.resource::<Guide>().0.clone();
    let mut index = world.remove_resource::<PositionIndex>().unwrap();
    let current_count = current.map_or(0, |step| step + 1);
    let target_count = target + 1;
    if current_count > target_count {
        for step in guide.steps[target_count..current_count].iter().rev() {
            remove_blocks(world, &mut index, &step.added);
            add_blocks(world, &mut index, &step.removed);
        }
    } else {
        for step in &guide.steps[current_count..target_count] {
            remove_blocks(world, &mut index, &step.removed);
            add_blocks(world, &mut index, &step.added);
        }
    }
    world.insert_resource(index);
    world.resource_mut::<Selection>().0 = Some(target);
}

fn remove_blocks(world: &mut World, index: &mut PositionIndex, blocks: &[PlacedBlock]) {
    for block in blocks {
        if let Some(entity) = index.0.remove(&block.pos) {
            world.despawn(entity);
        }
    }
}
fn add_blocks(world: &mut World, index: &mut PositionIndex, blocks: &[PlacedBlock]) {
    for block in blocks {
        let entity = world
            .spawn((BlockPosition(block.pos), Block(block.state.clone())))
            .id();
        index.0.insert(block.pos, entity);
    }
}

pub fn snapshot(world: &mut World) -> Option<Snapshot> {
    let step = world.resource::<Selection>().0?;
    let mut query = world.query::<(&BlockPosition, &Block)>();
    let mut blocks = query
        .iter(world)
        .map(|(pos, state)| PlacedBlock {
            pos: pos.0,
            state: state.0.clone(),
        })
        .collect::<Vec<_>>();
    blocks.sort_by_key(|block| block.pos);
    let bounds = blocks.first().map(|first| {
        let mut bounds = [first.pos.0, first.pos.0];
        for block in &blocks {
            for axis in 0..3 {
                bounds[0][axis] = bounds[0][axis].min(block.pos.0[axis]);
                bounds[1][axis] = bounds[1][axis].max(block.pos.0[axis]);
            }
        }
        bounds
    });
    let selected = &world.resource::<Guide>().0.steps[step];
    let mut groups = BTreeMap::<(String, String), MaterialChange>::new();
    for (operation, items) in [("add", &selected.added), ("remove", &selected.removed)] {
        for block in items {
            let key = (
                operation.to_owned(),
                mcguide_core::state_label(&block.state),
            );
            groups
                .entry(key)
                .or_insert_with(|| MaterialChange {
                    operation,
                    state: block.state.clone(),
                    positions: Vec::new(),
                })
                .positions
                .push(block.pos);
        }
    }
    Some(Snapshot {
        step,
        blocks,
        bounds,
        added: selected.added.clone(),
        removed: selected.removed.clone(),
        changes: groups.into_values().collect(),
    })
}
