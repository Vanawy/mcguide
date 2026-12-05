use crate::*;
use std::collections::{HashMap, HashSet};

/// Compile against one sparse world, retaining deltas instead of per-step copies.
pub fn compile(source: &str) -> Compilation {
    let parsed = parse(source);
    let mut diagnostics = parsed.diagnostics;
    let Some(document) = parsed.document else {
        return Compilation {
            guide: None,
            diagnostics,
        };
    };
    if document.minecraft != "26.3" {
        diagnostics.push(diagnostic(
            "game-version",
            format!(
                "Minecraft `{}` is not supported by this build; use Java 26.3.",
                document.minecraft
            ),
            Span {
                line: 1,
                column: 1,
                length: 1,
            },
        ));
        return Compilation {
            guide: None,
            diagnostics,
        };
    }
    let registry = registry();
    let mut world: HashMap<Position, BlockState> = HashMap::new();
    let mut steps = Vec::new();
    let title_tokens = text_tokens(&document.title, registry);
    reference_warnings(
        &title_tokens,
        Span {
            line: 1,
            column: 1,
            length: 1,
        },
        None,
        &mut diagnostics,
    );

    for (index, step) in document.steps.into_iter().enumerate() {
        let error_count = diagnostics.len();
        let mut removed_positions = HashSet::new();
        let mut added_positions = HashSet::new();
        let mut removed = Vec::new();
        let mut added = Vec::new();
        for change in &step.changes {
            if let Err(message) = registry.validate(&change.block) {
                let mut error = diagnostic("block-state", message, change.span);
                error.step = Some(index);
                diagnostics.push(error);
                continue;
            }
            let seen = match change.operation {
                Operation::Remove => &mut removed_positions,
                Operation::Add => &mut added_positions,
            };
            for &pos in &change.positions {
                if !seen.insert(pos) {
                    conflict(
                        &mut diagnostics,
                        index,
                        change.span,
                        pos,
                        "duplicate-change",
                        "This position appears more than once for the same operation in this step."
                            .into(),
                    );
                }
            }
        }
        if diagnostics.len() != error_count {
            break;
        }
        // All removal guards inspect the pre-step world, independent of source order.
        for change in step
            .changes
            .iter()
            .filter(|c| c.operation == Operation::Remove)
        {
            for &pos in &change.positions {
                match world.get(&pos) {
                    None => conflict(
                        &mut diagnostics,
                        index,
                        change.span,
                        pos,
                        "missing-block",
                        format!(
                            "Cannot remove `{}`: the position is empty (air).",
                            state_label(&change.block)
                        ),
                    ),
                    Some(actual)
                        if actual.id != change.block.id
                            || change
                                .block
                                .properties
                                .iter()
                                .any(|(key, value)| actual.properties.get(key) != Some(value)) =>
                    {
                        conflict(
                            &mut diagnostics,
                            index,
                            change.span,
                            pos,
                            "removal-conflict",
                            format!(
                                "Expected `{}`; found `{}`.",
                                state_label(&change.block),
                                state_label(actual)
                            ),
                        );
                    }
                    Some(actual) => removed.push(PlacedBlock {
                        pos,
                        state: actual.clone(),
                    }),
                }
            }
        }
        for change in step
            .changes
            .iter()
            .filter(|c| c.operation == Operation::Add)
        {
            let state = registry.normalize(&change.block);
            for &pos in &change.positions {
                if let Some(actual) = world
                    .get(&pos)
                    .filter(|_| !removed_positions.contains(&pos))
                {
                    conflict(
                        &mut diagnostics,
                        index,
                        change.span,
                        pos,
                        "occupied-position",
                        format!(
                            "Cannot add `{}` onto `{}`. Explicitly remove the existing block in this step.",
                            state_label(&state),
                            state_label(actual)
                        ),
                    );
                } else {
                    added.push(PlacedBlock {
                        pos,
                        state: state.clone(),
                    });
                }
            }
        }
        if diagnostics.len() != error_count {
            break;
        }
        for block in &removed {
            world.remove(&block.pos);
        }
        for block in &added {
            world.insert(block.pos, block.state.clone());
        }
        let title = step
            .title
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| format!("Step {}", index + 1));
        let title_tokens = text_tokens(&title, registry);
        let description_tokens = text_tokens(&step.description, registry);
        let span = Span {
            line: step.start_line,
            column: 1,
            length: 5,
        };
        reference_warnings(&title_tokens, span, Some(index), &mut diagnostics);
        reference_warnings(&description_tokens, span, Some(index), &mut diagnostics);
        steps.push(CompiledStep {
            title,
            title_tokens,
            description: step.description,
            description_tokens,
            start_line: step.start_line,
            end_line: step.end_line,
            added,
            removed,
        });
    }
    let has_errors = diagnostics.iter().any(|d| d.severity == Severity::Error);
    let guide = (!has_errors).then_some(CompiledGuide {
        title: document.title,
        title_tokens,
        minecraft: document.minecraft,
        steps,
    });
    Compilation { guide, diagnostics }
}

fn conflict(
    diagnostics: &mut Vec<Diagnostic>,
    step: usize,
    span: Span,
    position: Position,
    code: &str,
    message: String,
) {
    diagnostics.push(Diagnostic {
        severity: Severity::Error,
        code: code.into(),
        message: format!(
            "Step {}, at {},{},{}: {message}",
            step + 1,
            position.0[0],
            position.0[1],
            position.0[2]
        ),
        span,
        step: Some(step),
        position: Some(position),
    });
}

fn reference_warnings(
    tokens: &[TextToken],
    span: Span,
    step: Option<usize>,
    diagnostics: &mut Vec<Diagnostic>,
) {
    for token in tokens {
        if let TextToken::Reference {
            id, known: false, ..
        } = token
        {
            diagnostics.push(Diagnostic {
                severity: Severity::Warning,
                code: "unknown-reference".into(),
                message: format!(
                    "Unknown text reference `[{id}]`; a placeholder icon will be shown."
                ),
                span,
                step,
                position: None,
            });
        }
    }
}
