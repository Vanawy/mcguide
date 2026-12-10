//! Standalone ECS: block occupancy and quantified item groups, reversible deltas.
use bevy_ecs::prelude::*;
use mcguide_core::{
    BlockState, CompiledGuide, MarkerAnchor, MaterialKind, PlacedBlock, PlacedMarker, Position,
};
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
#[derive(Component)]
struct MarkerUnits(PlacedMarker);
#[derive(Resource, Default)]
struct MarkerIndex(HashMap<MarkerAnchor, Entity>);
#[derive(Resource, Default)]
pub struct Selection(pub Option<usize>);
#[derive(Resource)]
struct RequestedStep(usize);

#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct MaterialChange {
    pub kind: MaterialKind,
    pub operation: &'static str,
    pub id: String,
    pub count: u64,
    pub markers: Vec<PlacedMarker>,
    pub variants: Vec<MaterialVariant>,
}

#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct MaterialVariant {
    pub state: BlockState,
    pub positions: Vec<Position>,
    pub automatic_connections: bool,
}

#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct Snapshot {
    pub step: usize,
    pub blocks: Vec<PlacedBlock>,
    pub added: Vec<PlacedBlock>,
    pub removed: Vec<PlacedBlock>,
    pub changes: Vec<MaterialChange>,
    pub markers: Vec<PlacedMarker>,
    pub markers_added: Vec<PlacedMarker>,
    pub markers_removed: Vec<PlacedMarker>,
    pub marker_anchors: Vec<MarkerAnchor>,
    pub bounds: Option<[[i32; 3]; 2]>,
}

pub fn create_world(guide: CompiledGuide) -> World {
    let mut world = World::new();
    world.insert_resource(Guide(Arc::new(guide)));
    world.insert_resource(PositionIndex::default());
    world.insert_resource(MarkerIndex::default());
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
    let mut marker_index = world.remove_resource::<MarkerIndex>().unwrap();
    let current_count = current.map_or(0, |step| step + 1);
    let target_count = target + 1;
    if current_count > target_count {
        for step in guide.steps[target_count..current_count].iter().rev() {
            remove_blocks(world, &mut index, &step.added);
            add_blocks(world, &mut index, &step.removed);
            change_markers(
                world,
                &mut marker_index,
                &step.markers_added,
                &step.markers_removed,
            );
        }
    } else {
        for step in &guide.steps[current_count..target_count] {
            remove_blocks(world, &mut index, &step.removed);
            add_blocks(world, &mut index, &step.added);
            change_markers(
                world,
                &mut marker_index,
                &step.markers_removed,
                &step.markers_added,
            );
        }
    }
    world.insert_resource(index);
    world.insert_resource(marker_index);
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

/// Validated compact deltas update one entity per item type/anchor, never per unit.
fn change_markers(
    world: &mut World,
    index: &mut MarkerIndex,
    removed: &[PlacedMarker],
    added: &[PlacedMarker],
) {
    for item in removed {
        let key = MarkerAnchor {
            kind: item.kind,
            pos: item.pos,
            id: item.id.clone(),
        };
        let entity = index.0[&key];
        let mut units = world
            .get_mut::<MarkerUnits>(entity)
            .expect("Indexed guide item");
        units.0.quantity = units
            .0
            .quantity
            .checked_sub(item.quantity)
            .expect("Validated item removal");
        if units.0.quantity == 0 {
            world.despawn(entity);
            index.0.remove(&key);
        }
    }
    for item in added {
        let key = MarkerAnchor {
            kind: item.kind,
            pos: item.pos,
            id: item.id.clone(),
        };
        if let Some(&entity) = index.0.get(&key) {
            let mut units = world
                .get_mut::<MarkerUnits>(entity)
                .expect("Indexed guide item");
            units.0.quantity = units
                .0
                .quantity
                .checked_add(item.quantity)
                .expect("Validated item addition");
        } else {
            index
                .0
                .insert(key, world.spawn(MarkerUnits(item.clone())).id());
        }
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
    let mut query = world.query::<&MarkerUnits>();
    let mut markers: Vec<_> = query.iter(world).map(|units| units.0.clone()).collect();
    markers.sort_by(|a, b| (&a.pos, a.kind, &a.id).cmp(&(&b.pos, b.kind, &b.id)));
    let positions: Vec<_> = blocks
        .iter()
        .map(|b| b.pos)
        .chain(markers.iter().map(|i| i.pos))
        .collect();
    let bounds = positions.first().map(|first| {
        let mut bounds = [first.0, first.0];
        for pos in &positions {
            for axis in 0..3 {
                bounds[0][axis] = bounds[0][axis].min(pos.0[axis]);
                bounds[1][axis] = bounds[1][axis].max(pos.0[axis]);
            }
        }
        bounds
    });
    let selected = &world.resource::<Guide>().0.steps[step];
    let mut groups = BTreeMap::<(&str, String), BTreeMap<String, MaterialVariant>>::new();
    for (operation, markers) in [("add", &selected.added), ("remove", &selected.removed)] {
        for block in markers {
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
    let mut changes: Vec<_> = groups
        .into_iter()
        .map(|((operation, id), variants)| {
            let variants: Vec<_> = variants.into_values().collect();
            MaterialChange {
                operation,
                id,
                kind: MaterialKind::Block,
                markers: Vec::new(),
                count: variants
                    .iter()
                    .map(|variant| variant.positions.len() as u64)
                    .sum(),
                variants,
            }
        })
        .collect();
    for (operation, markers) in [
        ("add", &selected.markers_added),
        ("remove", &selected.markers_removed),
    ] {
        let mut groups = BTreeMap::<(mcguide_core::MarkerKind, String), Vec<PlacedMarker>>::new();
        for item in markers {
            groups
                .entry((item.kind, item.id.clone()))
                .or_default()
                .push(item.clone());
        }
        for ((kind, id), markers) in groups {
            changes.push(MaterialChange {
                operation,
                id,
                kind: kind.into(),
                count: markers.iter().map(|i| i.quantity).sum(),
                variants: Vec::new(),
                markers,
            });
        }
    }
    Some(Snapshot {
        step,
        blocks,
        bounds,
        added: selected.added.clone(),
        removed: selected.removed.clone(),
        markers,
        markers_added: selected.markers_added.clone(),
        markers_removed: selected.markers_removed.clone(),
        marker_anchors: world.resource::<Guide>().0.marker_anchors.clone(),
        changes,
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
