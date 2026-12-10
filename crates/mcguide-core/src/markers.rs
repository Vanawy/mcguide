//! Quantified marker deltas never share the block occupancy map.
use crate::diagnostics::Issues;
use crate::*;
use std::collections::BTreeMap;

pub(crate) type MarkerWorld = BTreeMap<MarkerAnchor, u64>;
#[derive(Default)]
pub(crate) struct MarkerDelta {
    pub added: Vec<PlacedMarker>,
    pub removed: Vec<PlacedMarker>,
}

/// Aggregate raw occurrences, then validate against pre-step quantities.
/// No world mutation happens until all block and marker checks have passed.
pub(crate) fn compile_markers(
    changes: &[Change],
    world: &MarkerWorld,
    step: usize,
    issues: &mut Issues,
) -> MarkerDelta {
    let mut additions = BTreeMap::<MarkerAnchor, (u64, Span)>::new();
    let mut removals = BTreeMap::<MarkerAnchor, (u64, Span)>::new();
    for change in changes {
        let ChangeTarget::Marker { kind, id, quantity } = &change.target else {
            continue;
        };
        if let Err(message) = registry().validate_marker(*kind, id) {
            let mut d = diagnostic(&format!("{}-id", kind.name()), message, change.span);
            d.step = Some(step);
            issues.push(d);
            continue;
        }
        let entries = if change.operation == Operation::Add {
            &mut additions
        } else {
            &mut removals
        };
        for region in &change.regions {
            if region.identical_corners {
                issues.warning(
                    "identical-corners",
                    "Identical corners select one marker anchor.".into(),
                    region.span,
                    Some(step),
                    Some(region.min),
                );
            }
            for pos in region.positions() {
                let (count, _) = entries
                    .entry(MarkerAnchor {
                        kind: *kind,
                        pos,
                        id: id.clone(),
                    })
                    .or_insert((0, change.span));
                if let Some(next) = count.checked_add(*quantity) {
                    *count = next;
                } else {
                    issues.at(
                        &format!("{}-quantity-overflow", kind.name()),
                        format!("Quantity of `{id}` exceeds u64 range."),
                        change.span,
                        step,
                        pos,
                    );
                }
            }
        }
    }
    for (key, (quantity, span)) in &removals {
        let available = world.get(key).copied().unwrap_or(0);
        if *quantity > available {
            issues.at(&format!("missing-{}", key.kind.name()), format!("Cannot remove {quantity} `{}` {} units; only {available} are present before this step.", key.id, key.kind.name()), *span, step, key.pos);
        }
    }
    for (key, (quantity, span)) in &additions {
        let removed = removals.get(key).map_or(0, |entry| entry.0);
        let available = world.get(key).copied().unwrap_or(0);
        if available
            .checked_sub(removed)
            .and_then(|n| n.checked_add(*quantity))
            .is_none()
            && removed <= available
        {
            issues.at(
                &format!("{}-quantity-overflow", key.kind.name()),
                format!("Live quantity of `{}` exceeds u64 range.", key.id),
                *span,
                step,
                key.pos,
            );
        }
    }
    let placed = |entries: BTreeMap<MarkerAnchor, (u64, Span)>| {
        entries
            .into_iter()
            .map(|(key, (quantity, _))| PlacedMarker {
                kind: key.kind,
                pos: key.pos,
                id: key.id,
                quantity,
            })
            .collect()
    };
    MarkerDelta {
        added: placed(additions),
        removed: placed(removals),
    }
}

pub(crate) fn apply_markers(
    world: &mut MarkerWorld,
    removed: &[PlacedMarker],
    added: &[PlacedMarker],
) {
    for item in removed {
        let key = MarkerAnchor {
            kind: item.kind,
            pos: item.pos,
            id: item.id.clone(),
        };
        let remaining = world[&key] - item.quantity;
        if remaining == 0 {
            world.remove(&key);
        } else {
            world.insert(key, remaining);
        }
    }
    for item in added {
        *world
            .entry(MarkerAnchor {
                kind: item.kind,
                pos: item.pos,
                id: item.id.clone(),
            })
            .or_default() += item.quantity;
    }
}
