//! Reader choices and pure scene projection, independent of browser storage.
use crate::{BlockState, is_placeholder, registry};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum ReaderChoice {
    #[default]
    Unassigned,
    None,
    Block {
        state: BlockState,
    },
}
pub type ReaderChoices = BTreeMap<String, ReaderChoice>;

/// Interpret an already normalized reader choice without changing logical occupancy.
/// None hides a cell; unassigned placeholders retain their authored identity.
pub(crate) fn resolved_state<'a>(
    state: &'a BlockState,
    choices: &'a ReaderChoices,
) -> Option<&'a BlockState> {
    if !is_placeholder(&state.id) {
        return Some(state);
    }
    match choices.get(&state.id) {
        Some(ReaderChoice::None) => None,
        Some(ReaderChoice::Block { state }) => Some(state),
        _ => Some(state),
    }
}

/// Resolve the full scene and both overlays before applying neighbor rules.
/// Logical deltas and material summaries remain authored, including None cells.
pub fn project_reader_states(
    input: crate::RenderStates,
    choices: &ReaderChoices,
) -> Result<crate::RenderStates, String> {
    let choices = normalize_choices(choices)?;
    let project = |blocks: Vec<crate::PlacedBlock>| {
        blocks
            .into_iter()
            .filter_map(|block| {
                if !is_placeholder(&block.state.id) {
                    return Some(block);
                }
                resolved_state(&block.state, &choices).map(|state| crate::PlacedBlock {
                    pos: block.pos,
                    state: state.clone(),
                })
            })
            .collect()
    };
    Ok(crate::resolve_connections(crate::RenderStates {
        blocks: project(input.blocks),
        added: project(input.added),
        removed: project(input.removed),
    }))
}

pub fn normalize_choices(choices: &ReaderChoices) -> Result<ReaderChoices, String> {
    choices
        .iter()
        .map(|(id, choice)| {
            if !is_placeholder(id) || !crate::parser::valid_identifier(id) {
                return Err(format!("Not a placeholder ID: {id}"));
            }
            let choice = match choice {
                ReaderChoice::Block { state } => {
                    registry().validate(state)?;
                    ReaderChoice::Block {
                        state: registry().normalize(state),
                    }
                }
                other => other.clone(),
            };
            Ok((id.clone(), choice))
        })
        .collect()
}
