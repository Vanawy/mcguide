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
    pub id: String,
    pub count: usize,
    pub variants: Vec<MaterialVariant>,
}

#[derive(Serialize)]
pub struct MaterialVariant {
    pub state: BlockState,
    pub positions: Vec<Position>,
    pub automatic_connections: bool,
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
    let mut groups = BTreeMap::<(&str, String), BTreeMap<String, MaterialVariant>>::new();
    for (operation, items) in [("add", &selected.added), ("remove", &selected.removed)] {
        for block in items {
            groups
                .entry((operation, block.state.id.clone()))
                .or_default()
                .entry(mcguide_core::state_label(&block.state))
                .or_insert_with(|| MaterialVariant {
                    state: block.state.clone(),
                    positions: Vec::new(),
                    automatic_connections: mcguide_core::has_automatic_connections(&block.state),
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
        changes: groups
            .into_iter()
            .map(|((operation, id), variants)| {
                let variants: Vec<_> = variants.into_values().collect();
                MaterialChange {
                    operation,
                    id,
                    count: variants.iter().map(|variant| variant.positions.len()).sum(),
                    variants,
                }
            })
            .collect(),
    })
}

/// Reader projection leaves the ECS and authored summaries untouched. Callers
/// choose worker execution; native/CLI snapshots retain logical block states.
pub fn reader_snapshot(
    world: &mut World,
    choices: &mcguide_core::ReaderChoices,
) -> Result<Option<Snapshot>, String> {
    let Some(mut snapshot) = snapshot(world) else {
        return Ok(None);
    };
    let projected = mcguide_core::project_reader_states(
        mcguide_core::RenderStates {
            blocks: snapshot.blocks,
            added: snapshot.added,
            removed: snapshot.removed,
        },
        choices,
    )?;
    snapshot.blocks = projected.blocks;
    snapshot.added = projected.added;
    snapshot.removed = projected.removed;
    Ok(Some(snapshot))
}
