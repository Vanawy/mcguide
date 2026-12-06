use crate::reader::resolved_state;
use crate::{CompiledGuide, ReaderChoices, is_placeholder, normalize_choices};
use serde::Serialize;
use std::collections::BTreeMap;

#[derive(Debug, Serialize)]
pub struct ResourceCount {
    pub id: String,
    pub label: String,
    pub quantity: u64,
    pub unassigned: bool,
}
#[derive(Debug, Serialize)]
pub struct ResourceSummary {
    pub rows: Vec<ResourceCount>,
    pub incomplete: bool,
}

/// Count merged resolved contributions before measuring peaks. Summing peaks of
/// individual placeholder IDs would overcount when they are reused over time.
pub fn resource_summary(
    guide: &CompiledGuide,
    choices: &ReaderChoices,
    include_temporary: bool,
) -> Result<ResourceSummary, String> {
    let choices = normalize_choices(choices)?;
    let mut live = BTreeMap::<String, u64>::new();
    let mut peak = BTreeMap::<String, u64>::new();
    for step in &guide.steps {
        for (remove, blocks) in [(true, &step.removed), (false, &step.added)] {
            for block in blocks {
                let Some(state) = resolved_state(&block.state, &choices) else {
                    continue;
                };
                let id = &state.id;
                let count = live.entry(id.clone()).or_default();
                *count = if remove {
                    count.checked_sub(1)
                } else {
                    count.checked_add(1)
                }
                .ok_or("Resource count invariant/overflow error")?;
            }
        }
        for (id, count) in &live {
            let maximum = peak.entry(id.clone()).or_default();
            *maximum = (*maximum).max(*count);
        }
    }
    let counts = if include_temporary { peak } else { live };
    let rows: Vec<_> = counts
        .into_iter()
        .filter(|(_, quantity)| *quantity > 0)
        .map(|(id, quantity)| ResourceCount {
            unassigned: is_placeholder(&id),
            label: if let Some(name) = id.strip_prefix("placeholder:") {
                let label = crate::registry::label(&name.replace(['/', '.', '-'], "_"));
                if label.trim().is_empty() {
                    id.clone()
                } else {
                    label
                }
            } else {
                crate::registry::label(&id)
            },
            id,
            quantity,
        })
        .collect();
    Ok(ResourceSummary {
        incomplete: rows.iter().any(|r| r.unassigned),
        rows,
    })
}
