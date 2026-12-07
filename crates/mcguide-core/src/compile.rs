use crate::*;
use std::collections::{BTreeMap, BTreeSet, HashMap};

pub fn compile(source: &str) -> Compilation {
    compile_with_budget(source, DEFAULT_BUDGET)
}

/// A checked preflight precedes all region expansion. Compilation retains a
/// sparse logical world; reader substitutions never enter its conflict rules.
pub fn compile_with_budget(source: &str, budget: u64) -> Compilation {
    let parsed = parse(source);
    let mut issues = Issues::default();
    for d in parsed.diagnostics {
        issues.push(d);
    }
    let Some(document) = parsed.document else {
        return Compilation {
            guide: None,
            diagnostics: issues.finish(),
            version: None,
            name: None,
            requested_budget: None,
            operations: "0".into(),
        };
    };
    let span = Span {
        line: 1,
        column: 1,
        length: 1,
    };
    let operations = document
        .steps
        .iter()
        .flat_map(|s| &s.changes)
        .flat_map(|c| &c.regions)
        .try_fold(0_u128, |sum, r| sum.checked_add(r.volume()))
        .unwrap_or(u128::MAX);
    let version = Some(document.version);
    let name = document.name.clone();
    let requested_budget = document.requested_budget.map(|n| n.to_string());
    if document.minecraft != "26.3" {
        issues.push(diagnostic(
            "game-version",
            format!(
                "Minecraft `{}` is not supported; use Java 26.3.",
                document.minecraft
            ),
            span,
        ));
    }
    if document
        .requested_budget
        .is_some_and(|n| u128::from(n) < operations)
    {
        issues.warning(
            "budget-request-small",
            format!("requested-budget is smaller than the {operations} authored operations."),
            span,
            None,
            None,
        );
    }
    if operations > u128::from(budget) {
        issues.push(diagnostic("operation-budget", format!("Guide has {operations} expanded operations; the approved limit is {budget}. Inspect the source and explicitly raise the limit before expansion. Later steps have not been validated."), span));
    }
    if issues.errors {
        return Compilation {
            guide: None,
            diagnostics: issues.finish(),
            version,
            name,
            requested_budget,
            operations: operations.to_string(),
        };
    }
    let placeholders: BTreeSet<String> = if document.version == 2 {
        document
            .steps
            .iter()
            .flat_map(|s| &s.changes)
            .filter(|c| is_placeholder(&c.block.id))
            .map(|c| c.block.id.clone())
            .collect()
    } else {
        BTreeSet::new()
    };
    let mut world = HashMap::<Position, BlockState>::new();
    let mut steps = Vec::new();
    let title_tokens = materials(&document.title, &placeholders);
    warn_references(&title_tokens, span, None, &mut issues);
    for (index, step) in document.steps.into_iter().enumerate() {
        let mut additions = BTreeMap::<Position, (BlockState, Span)>::new();
        let mut removals = BTreeMap::<Position, (BlockState, Span)>::new();
        for change in &step.changes {
            let valid = if document.version == 2 && is_placeholder(&change.block.id) {
                if change.block.properties.is_empty() {
                    Ok(())
                } else {
                    Err("Placeholder commands are property-free. Configure the chosen block state in Placeholders; use distinct IDs for different orientations.".into())
                }
            } else {
                registry().validate(&change.block)
            };
            if let Err(message) = valid {
                let mut d = diagnostic("block-state", message, change.span);
                d.step = Some(index);
                issues.push(d);
                continue;
            }
            let state = if change.operation == Operation::Add {
                registry().normalize(&change.block)
            } else {
                change.block.clone()
            };
            let entries = if change.operation == Operation::Add {
                &mut additions
            } else {
                &mut removals
            };
            for region in &change.regions {
                if region.identical_corners {
                    issues.warning(
                        "identical-corners",
                        "Identical corners select one block.".into(),
                        region.span,
                        Some(index),
                        Some(region.min),
                    );
                }
                for pos in region.positions() {
                    if let Some((previous, _)) = entries.get_mut(&pos) {
                        if document.version == 1 {
                            issues.at("duplicate-change", "This position appears more than once for the same operation in this step.".into(), region.span, index, pos);
                        } else {
                            let compatible = previous.id == state.id
                                && if change.operation == Operation::Add {
                                    *previous == state
                                } else {
                                    state.properties.iter().all(|(k, v)| {
                                        previous.properties.get(k).is_none_or(|old| old == v)
                                    })
                                };
                            if compatible {
                                previous.properties.extend(state.properties.clone());
                                issues.warning(
                                    "overlapping-change",
                                    "Compatible overlapping changes are counted once.".into(),
                                    region.span,
                                    Some(index),
                                    Some(pos),
                                );
                            } else {
                                issues.at("overlap-conflict", format!("Overlapping `{}` and `{}` have different IDs or conflicting properties.", state_label(previous), state_label(&state)), region.span, index, pos);
                            }
                        }
                    } else {
                        entries.insert(pos, (state.clone(), region.span));
                    }
                }
            }
        }
        if issues.errors {
            break;
        }
        let mut removed = Vec::new();
        for (&pos, (guard, span)) in &removals {
            match world.get(&pos) {
                None => issues.at(
                    "missing-block",
                    format!(
                        "Cannot remove `{}`: the position is empty (air).",
                        state_label(guard)
                    ),
                    *span,
                    index,
                    pos,
                ),
                Some(actual)
                    if {
                        let resolved = crate::infer_wire(pos, actual, |p| world.get(&p));
                        actual.id != guard.id
                            || guard
                                .properties
                                .iter()
                                .any(|(k, v)| resolved.properties.get(k) != Some(v))
                    } =>
                {
                    issues.at(
                        "removal-conflict",
                        format!(
                            "Expected `{}`; found `{}`.",
                            state_label(guard),
                            state_label(&crate::infer_wire(pos, actual, |p| world.get(&p)))
                        ),
                        *span,
                        index,
                        pos,
                    )
                }
                Some(actual) => removed.push(PlacedBlock {
                    pos,
                    state: actual.clone(),
                }),
            }
        }
        let mut added = Vec::new();
        for (&pos, (state, span)) in &additions {
            if let Some(actual) = world.get(&pos).filter(|_| !removals.contains_key(&pos)) {
                issues.at("occupied-position", format!("Cannot add `{}` onto `{}`. Explicitly remove the existing block in this step.", state_label(state), state_label(actual)), *span, index, pos);
            } else {
                added.push(PlacedBlock {
                    pos,
                    state: state.clone(),
                });
            }
        }
        if issues.errors {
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
        let title_tokens = materials(&title, &placeholders);
        let span = Span {
            line: step.start_line,
            column: 1,
            length: 5,
        };
        warn_references(&title_tokens, span, Some(index), &mut issues);
        let mut description_tokens = Vec::new();
        for (n, line) in step.prose.iter().enumerate() {
            if n > 0 {
                description_tokens.push(TextToken::Text { text: "\n".into() });
            }
            let tokens = if document.version == 2 {
                prose_tokens(line, index, &placeholders, &mut issues)
            } else {
                materials(&line.text, &placeholders)
            };
            warn_references(&tokens, line.span, Some(index), &mut issues);
            description_tokens.extend(tokens);
        }
        steps.push(CompiledStep {
            title,
            exclude_materials: step.exclude_materials,
            title_tokens,
            description: step.description,
            description_tokens,
            start_line: step.start_line,
            end_line: step.end_line,
            added,
            removed,
        });
        if issues.errors {
            break;
        }
    }
    let guide = (!issues.errors).then_some(CompiledGuide {
        version: document.version,
        name: name.clone(),
        placeholders: placeholders.into_iter().collect(),
        title: document.title,
        title_tokens,
        minecraft: document.minecraft,
        steps,
    });
    Compilation {
        guide,
        diagnostics: issues.finish(),
        version,
        name,
        requested_budget,
        operations: operations.to_string(),
    }
}

fn materials(text: &str, ids: &BTreeSet<String>) -> Vec<TextToken> {
    let mut tokens = text_tokens(text, registry());
    for token in &mut tokens {
        if let TextToken::Reference {
            id, known, kind, ..
        } = token
            && ids.contains(id)
        {
            *known = true;
            *kind = "placeholder".into();
        }
    }
    tokens
}

fn prose_tokens(
    line: &SourceText,
    step: usize,
    ids: &BTreeSet<String>,
    issues: &mut Issues,
) -> Vec<TextToken> {
    let mut tokens = Vec::new();
    let mut cursor = 0;
    for c in crate::coordinates::candidates(&line.text) {
        tokens.extend(materials(&line.text[cursor..c.start], ids));
        if c.marker > c.start {
            tokens.extend(materials(&line.text[c.start + 1..c.end], ids));
        } else {
            let span = Span {
                column: line.span.column + line.text[..c.marker].chars().count(),
                length: line.text[c.marker..c.end].chars().count(),
                ..line.span
            };
            match crate::coordinates::reference(&line.text[c.marker..c.end], span) {
                Ok((region, length)) => {
                    if region.identical_corners {
                        issues.warning(
                            "identical-corners",
                            "Identical reference corners select one cell.".into(),
                            span,
                            Some(step),
                            Some(region.min),
                        );
                    }
                    tokens.push(TextToken::Coordinate {
                        label: line.text[c.marker..c.marker + length].into(),
                        min: region.min,
                        max: region.max,
                    });
                    tokens.extend(materials(&line.text[c.marker + length..c.end], ids));
                }
                Err(message) => {
                    let mut d = diagnostic("coordinate-reference", message, span);
                    d.step = Some(step);
                    issues.push(d);
                    tokens.extend(materials(&line.text[c.marker..c.end], ids));
                }
            }
        }
        cursor = c.end;
    }
    tokens.extend(materials(&line.text[cursor..], ids));
    tokens
}

fn warn_references(tokens: &[TextToken], span: Span, step: Option<usize>, issues: &mut Issues) {
    for t in tokens {
        if let TextToken::Reference {
            id, known: false, ..
        } = t
        {
            issues.warning(
                "unknown-reference",
                format!("Unknown text reference `[{id}]`; a placeholder icon will be shown."),
                span,
                step,
                None,
            );
        }
    }
}

/// Bound diagnostic memory independently of expanded input.
#[derive(Default)]
struct Issues {
    entries: Vec<Diagnostic>,
    keys: HashMap<(usize, usize, String, bool), Option<usize>>,
    errors: bool,
    suppressed: u64,
    suppressed_occurrences: u64,
}
impl Issues {
    fn push(&mut self, d: Diagnostic) {
        self.errors |= d.severity == Severity::Error;
        let key = (
            d.span.line,
            d.span.column,
            d.code.clone(),
            d.severity == Severity::Error,
        );
        if let Some(&index) = self.keys.get(&key) {
            let Some(i) = index else {
                self.suppressed_occurrences += 1;
                return;
            };
            let old = &mut self.entries[i];
            old.count += 1;
            if let Some(p) = d.position
                && old.examples.len() < 3
                && !old.examples.contains(&p)
            {
                old.examples.push(p);
            }
        } else if self.entries.len() < 100 {
            self.keys.insert(key, Some(self.entries.len()));
            self.entries.push(d);
        } else {
            self.keys.insert(key, None);
            self.suppressed += 1;
            self.suppressed_occurrences += 1;
        }
    }
    fn at(&mut self, code: &str, message: String, span: Span, step: usize, pos: Position) {
        let mut d = diagnostic(code, message, span);
        d.step = Some(step);
        d.position = Some(pos);
        d.examples.push(pos);
        self.push(d);
    }
    fn warning(
        &mut self,
        code: &str,
        message: String,
        span: Span,
        step: Option<usize>,
        position: Option<Position>,
    ) {
        let mut d = diagnostic(code, message, span);
        d.severity = Severity::Warning;
        d.step = step;
        d.position = position;
        d.examples = position.into_iter().collect();
        self.push(d);
    }
    fn finish(mut self) -> Vec<Diagnostic> {
        for d in &mut self.entries {
            if d.count > 1 {
                let examples = if d.examples.is_empty() {
                    String::new()
                } else {
                    format!(
                        "; examples: {}",
                        d.examples
                            .iter()
                            .map(|p| format!("{},{},{}", p.0[0], p.0[1], p.0[2]))
                            .collect::<Vec<_>>()
                            .join("; ")
                    )
                };
                d.message
                    .push_str(&format!(" ({} affected occurrences{}.)", d.count, examples));
            }
        }
        if self.suppressed > 0 {
            let mut d = diagnostic(
                "diagnostic-summary",
                format!(
                    "{} additional diagnostic groups ({} occurrences) omitted; at most 100 groups are shown.",
                    self.suppressed, self.suppressed_occurrences
                ),
                Span {
                    line: 1,
                    column: 1,
                    length: 1,
                },
            );
            d.severity = if self.errors {
                Severity::Error
            } else {
                Severity::Warning
            };
            self.entries.push(d);
        }
        self.entries
    }
}
