use crate::reader::resolved_state;
use crate::{CompiledGuide, MaterialKind, ReaderChoices, is_placeholder, normalize_choices};
use serde::Serialize;
use std::collections::BTreeMap;

#[derive(Debug, Serialize)]
pub struct ResourceCount {
    pub kind: MaterialKind,
    pub id: String,
    pub label: String,
    pub quantity: u64,
    pub unassigned: bool,
}
#[derive(Debug, Serialize)]
pub struct ResourceSupply {
    pub id: String,
    pub label: String,
}
#[derive(Debug, Serialize)]
pub struct ResourceSummary {
    pub rows: Vec<ResourceCount>,
    pub unassigned_supplies: Vec<ResourceSupply>,
    pub incomplete: bool,
}

const COUNT_ERROR: &str = "Resource count invariant/overflow error";

/// One resolved resource's coalesced contributions at an original source step.
#[derive(Clone, Copy)]
struct Event {
    step: usize,
    removed: u64,
    added: u64,
    excluded: bool,
}

#[derive(Default)]
struct Stock {
    live: u64,
    total: u64,
    supplied: u64,
}
impl Stock {
    fn apply(&mut self, event: Event) -> Result<(), String> {
        self.live = self
            .live
            .checked_sub(event.removed)
            .and_then(|n| n.checked_add(event.added))
            .ok_or(COUNT_ERROR)?;
        if self.live > self.total {
            let shortfall = self.live - self.total;
            if event.excluded {
                self.supplied = self.supplied.checked_add(shortfall).ok_or(COUNT_ERROR)?;
            }
            self.total = self.live;
        }
        Ok(())
    }
    fn required(&self, temporary: bool) -> Result<u64, String> {
        if temporary {
            self.total
                .checked_sub(self.supplied)
                .ok_or(COUNT_ERROR.into())
        } else {
            // Supplied stock intentionally covers final cells without provenance.
            Ok(self.live.saturating_sub(self.supplied))
        }
    }
}

fn count(events: &[Event]) -> Result<Stock, String> {
    let mut stock = Stock::default();
    for &event in events {
        stock.apply(event)?;
    }
    Ok(stock)
}

/// A supply that grows before any stock is freed and then stays placed is a
/// fixed live/supplied offset. Merging its ID cannot change additional needs.
fn fixed_supply(events: &[Event], first_removal: usize) -> Result<bool, String> {
    let mut live = 0_u64;
    for event in events {
        let next = live
            .checked_sub(event.removed)
            .and_then(|n| n.checked_add(event.added))
            .ok_or(COUNT_ERROR)?;
        if next < live || (next > live && (!event.excluded || event.step >= first_removal)) {
            return Ok(false);
        }
        live = next;
    }
    Ok(true)
}

/// Sharing an ID changes stock history, so merge step deltas before counting.
fn shared_count(a: &[Event], b: &[Event], temporary: bool) -> Result<u64, String> {
    let (mut i, mut j) = (0, 0);
    let mut stock = Stock::default();
    while i < a.len() || j < b.len() {
        let mut event = if j == b.len() || (i < a.len() && a[i].step <= b[j].step) {
            let event = a[i];
            i += 1;
            event
        } else {
            let event = b[j];
            j += 1;
            event
        };
        if j < b.len() && b[j].step == event.step {
            event.removed = event.removed.checked_add(b[j].removed).ok_or(COUNT_ERROR)?;
            event.added = event.added.checked_add(b[j].added).ok_or(COUNT_ERROR)?;
            j += 1;
        }
        stock.apply(event)?;
    }
    stock.required(temporary)
}

fn label(id: &str) -> String {
    if let Some(name) = id.strip_prefix("placeholder:") {
        let label = crate::registry::label(&name.replace(['/', '.', '-'], "_"));
        if label.trim().is_empty() {
            id.into()
        } else {
            label
        }
    } else {
        crate::registry::label(id)
    }
}

/// Chronological additional requirements with reusable, already-available stock.
/// No excluded additions reduces this to the existing per-ID peak/final model.
pub fn resource_summary(
    guide: &CompiledGuide,
    choices: &ReaderChoices,
    include_temporary: bool,
) -> Result<ResourceSummary, String> {
    let choices = normalize_choices(choices)?;
    let mut histories = BTreeMap::<String, Vec<Event>>::new();
    for (index, step) in guide.steps.iter().enumerate() {
        let mut deltas = BTreeMap::<String, (u64, u64)>::new();
        for (remove, blocks) in [(true, &step.removed), (false, &step.added)] {
            for block in blocks {
                let Some(state) = resolved_state(&block.state, &choices) else {
                    continue;
                };
                let counts = deltas.entry(state.id.clone()).or_default();
                let count = if remove { &mut counts.0 } else { &mut counts.1 };
                *count = count.checked_add(1).ok_or(COUNT_ERROR)?;
            }
        }
        for (id, (removed, added)) in deltas {
            histories.entry(id).or_default().push(Event {
                step: index,
                removed,
                added,
                excluded: step.exclude_materials,
            });
        }
    }
    let stocks = histories
        .iter()
        .map(|(id, events)| Ok((id, count(events)?)))
        .collect::<Result<BTreeMap<_, _>, String>>()?;
    let quantities = stocks
        .iter()
        .map(|(id, stock)| Ok((*id, stock.required(include_temporary)?)))
        .collect::<Result<BTreeMap<_, _>, String>>()?;
    let first_removal = guide
        .steps
        .iter()
        .position(|s| !s.removed.is_empty())
        .unwrap_or(usize::MAX);
    let ordinary_additions = histories
        .values()
        .flatten()
        .any(|e| !e.excluded && e.added > 0);
    let exclusion_additions = histories
        .values()
        .flatten()
        .any(|e| e.excluded && e.added > 0);
    let mut candidates = Vec::new();
    if exclusion_additions && ordinary_additions {
        for (id, events) in &histories {
            // Even previously purchased, now removed unknown stock can affect
            // whether a later excluded placement needs a fresh supply credit.
            if is_placeholder(id) && stocks[id].total > 0 && !fixed_supply(events, first_removal)? {
                candidates.push((id, events));
            }
        }
    }
    let mut unassigned_supplies = Vec::new();
    for (id, events) in &candidates {
        // Several unknown pools can interact even when every pair happens to
        // give the same total. Keep these provisional rather than enumerating
        // exponentially many reader mappings or claiming pairwise certainty.
        let mut relevant = candidates.len() > 1 && ordinary_additions;
        // A legal shared-block choice is a witness that this supply affects the
        // selected mode. Purely supplied permanent builds need no missing-choice
        // warning when their additional requirements are fixed at zero.
        for (other, other_events) in &histories {
            if relevant {
                break;
            }
            if other == *id {
                continue;
            }
            let separate = quantities[*id]
                .checked_add(quantities[other])
                .ok_or(COUNT_ERROR)?;
            if shared_count(events, other_events, include_temporary)? != separate {
                relevant = true;
                break;
            }
        }
        if relevant {
            unassigned_supplies.push(ResourceSupply {
                id: (*id).clone(),
                label: label(id),
            });
        }
    }
    let mut rows: Vec<_> = quantities
        .into_iter()
        .filter(|(_, n)| *n > 0)
        .map(|(id, quantity)| ResourceCount {
            kind: MaterialKind::Block,
            id: id.clone(),
            label: label(id),
            quantity,
            unassigned: is_placeholder(id),
        })
        .collect();
    let mut marker_histories = BTreeMap::<(crate::MarkerKind, String), Vec<Event>>::new();
    for (index, step) in guide.steps.iter().enumerate() {
        let mut deltas = BTreeMap::<(crate::MarkerKind, String), (u64, u64)>::new();
        for (remove, items) in [(true, &step.markers_removed), (false, &step.markers_added)] {
            for item in items {
                let counts = deltas.entry((item.kind, item.id.clone())).or_default();
                let count = if remove { &mut counts.0 } else { &mut counts.1 };
                *count = count.checked_add(item.quantity).ok_or(COUNT_ERROR)?;
            }
        }
        for (id, (removed, added)) in deltas {
            marker_histories.entry(id).or_default().push(Event {
                step: index,
                removed,
                added,
                excluded: step.exclude_materials,
            });
        }
    }
    for ((kind, id), events) in marker_histories {
        let quantity = count(&events)?.required(include_temporary)?;
        if quantity > 0 {
            rows.push(ResourceCount {
                kind: kind.into(),
                label: label(&id),
                id,
                quantity,
                unassigned: false,
            });
        }
    }
    Ok(ResourceSummary {
        incomplete: rows.iter().any(|r| r.unassigned) || !unassigned_supplies.is_empty(),
        rows,
        unassigned_supplies,
    })
}
