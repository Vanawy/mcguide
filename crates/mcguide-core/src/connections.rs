//! Static Java wire shape projection. Logical states keep omitted directions;
//! there is no circuit power simulation, block updating, or source rewriting.
use crate::{BlockState, PlacedBlock, Position, registry};
use serde::{Deserialize, Serialize};
use std::{collections::BTreeMap, sync::OnceLock};

const DIRECTIONS: [(&str, [i32; 3]); 4] = [
    ("north", [0, 0, -1]),
    ("east", [1, 0, 0]),
    ("south", [0, 0, 1]),
    ("west", [-1, 0, 0]),
];
const CONDUCTOR: u16 = 1;
const STURDY_UP: u16 = 1 << 1;
const CONNECT_NULL: u16 = 1 << 10;
const TRAPDOOR: u16 = 1 << 11;

#[derive(Deserialize)]
#[serde(untagged)]
enum Traits {
    Constant(u16),
    Stateful {
        properties: Vec<String>,
        states: BTreeMap<String, u16>,
    },
}
#[derive(Deserialize)]
struct Table {
    blocks: BTreeMap<String, Traits>,
}

fn traits(state: &BlockState) -> u16 {
    static TABLE: OnceLock<Table> = OnceLock::new();
    let table = TABLE.get_or_init(|| {
        serde_json::from_str(include_str!("../data/26.3/redstone-traits.json"))
            .expect("vendored Java block traits must be valid")
    });
    match table.blocks.get(&state.id) {
        Some(Traits::Constant(bits)) => *bits,
        Some(Traits::Stateful { properties, states }) => {
            let key = properties
                .iter()
                .map(|name| {
                    state
                        .properties
                        .get(name)
                        .map(String::as_str)
                        .or_else(|| registry().default_property(&state.id, name))
                        .unwrap_or("")
                })
                .collect::<Vec<_>>()
                .join(",");
            states.get(&key).copied().unwrap_or(0)
        }
        None => 0, // Unassigned placeholders have no invented physical behavior.
    }
}

fn offset(pos: Position, delta: [i32; 3]) -> Option<Position> {
    Some(Position([
        pos.0[0].checked_add(delta[0])?,
        pos.0[1].checked_add(delta[1])?,
        pos.0[2].checked_add(delta[2])?,
    ]))
}

/// Infer only omitted directions from the full, unsliced scene. Explicit
/// connection values (including an intentional dot) and power remain authored.
pub fn infer_wire<'a>(
    pos: Position,
    state: &BlockState,
    lookup: impl Fn(Position) -> Option<&'a BlockState>,
) -> BlockState {
    if !has_automatic_connections(state) {
        return state.clone();
    }
    let at = |pos: Option<Position>| pos.and_then(&lookup);
    let bits = |pos: Option<Position>| at(pos).map_or(0, traits);
    let can_up = bits(offset(pos, [0, 1, 0])) & CONDUCTOR == 0;
    let mut connections = ["none"; 4];
    for (direction, (_, delta)) in DIRECTIONS.iter().enumerate() {
        let neighbor = offset(pos, *delta);
        let flags = bits(neighbor);
        let supports_wire = flags & (STURDY_UP | TRAPDOOR) != 0
            || at(neighbor).is_some_and(|s| s.id == "minecraft:hopper");
        let above = neighbor.and_then(|p| offset(p, [0, 1, 0]));
        let below = neighbor.and_then(|p| offset(p, [0, -1, 0]));
        connections[direction] = if can_up && supports_wire && bits(above) & CONNECT_NULL != 0 {
            if flags & (1 << (2 + (direction + 2) % 4)) != 0 {
                "up"
            } else {
                "side"
            }
        } else if flags & (1 << (6 + direction)) != 0
            || (flags & CONDUCTOR == 0 && bits(below) & CONNECT_NULL != 0)
        {
            "side"
        } else {
            "none"
        };
    }
    // Placement begins with a cross. A lone connection keeps its opposite arm;
    // corners/Ts keep only real neighbors. An isolated automatic wire is a cross.
    let no_ns = connections[0] == "none" && connections[2] == "none";
    let no_ew = connections[1] == "none" && connections[3] == "none";
    for direction in [1, 3] {
        if no_ns && connections[direction] == "none" {
            connections[direction] = "side";
        }
    }
    for direction in [0, 2] {
        if no_ew && connections[direction] == "none" {
            connections[direction] = "side";
        }
    }
    let mut result = state.clone();
    for ((name, _), value) in DIRECTIONS.iter().zip(connections) {
        result
            .properties
            .entry((*name).into())
            .or_insert_with(|| value.into());
    }
    result
}

pub fn has_automatic_connections(state: &BlockState) -> bool {
    state.id == "minecraft:redstone_wire"
        && DIRECTIONS
            .iter()
            .any(|(name, _)| !state.properties.contains_key(*name))
}

#[derive(Deserialize, Serialize)]
pub struct RenderStates {
    pub blocks: Vec<PlacedBlock>,
    pub added: Vec<PlacedBlock>,
    pub removed: Vec<PlacedBlock>,
}

pub fn resolve_connections(input: RenderStates) -> RenderStates {
    if !input
        .blocks
        .iter()
        .chain(&input.removed)
        .any(|block| has_automatic_connections(&block.state))
    {
        return input;
    }
    let current: BTreeMap<_, _> = input
        .blocks
        .iter()
        .map(|block| (block.pos, &block.state))
        .collect();
    let mut previous = current.clone();
    for block in &input.added {
        previous.remove(&block.pos);
    }
    for block in &input.removed {
        previous.insert(block.pos, &block.state);
    }
    let project = |blocks: &[PlacedBlock], context: &BTreeMap<Position, &BlockState>| {
        blocks
            .iter()
            .map(|block| PlacedBlock {
                pos: block.pos,
                state: infer_wire(block.pos, &block.state, |p| context.get(&p).copied()),
            })
            .collect()
    };
    RenderStates {
        blocks: project(&input.blocks, &current),
        added: project(&input.added, &current),
        removed: project(&input.removed, &previous),
    }
}
