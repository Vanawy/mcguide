use crate::*;
use std::collections::BTreeMap;

struct OpenStep {
    step: Step,
    description: Option<Vec<SourceText>>,
    exclusion_seen: bool,
}

pub fn parse(source: &str) -> ParseResult {
    let mut diagnostics = Vec::new();
    let mut title = None;
    let mut name = None;
    let mut requested_budget = None;
    let mut version = 1;
    let mut minecraft = None;
    let mut steps = Vec::new();
    let mut current: Option<OpenStep> = None;
    let mut header_seen = false;
    let mut last_line = 1;

    for (index, original) in source.lines().enumerate() {
        let line = if index == 0 {
            original.trim_start_matches('\u{feff}')
        } else {
            original
        }
        .trim();
        let span = Span {
            line: index + 1,
            column: original.chars().count() - original.trim_start().chars().count() + 1,
            length: line.chars().count().max(1),
        };
        last_line = index + 1;
        if line.starts_with('#') {
            continue;
        }
        if !header_seen {
            if line.is_empty() {
                continue;
            }
            header_seen = true;
            if line == "mcguide 2" {
                version = 2;
            } else if line != "mcguide 1" {
                diagnostics.push(diagnostic(
                    "format-version",
                    "Unsupported format. Expected `mcguide 1` or `mcguide 2` as the first content line.",
                    span,
                ));
            }
            continue;
        }
        if let Some(open) = &mut current
            && let Some(prose) = &mut open.description
            && let Some(literal) = escaped_prose(line)
        {
            prose.push(SourceText {
                text: literal.into(),
                span: Span {
                    column: span.column + 1,
                    length: literal.chars().count(),
                    ..span
                },
            });
            continue;
        }
        if line == "begin" {
            if current.is_some() {
                diagnostics.push(diagnostic(
                    "nested-step",
                    "A step is already open. Close it with `end` before starting another.",
                    span,
                ));
            } else {
                current = Some(OpenStep {
                    step: Step {
                        title: None,
                        exclude_materials: false,
                        description: String::new(),
                        prose: Vec::new(),
                        changes: Vec::new(),
                        start_line: index + 1,
                        end_line: index + 1,
                    },
                    description: None,
                    exclusion_seen: false,
                });
            }
            continue;
        }
        if line == "end" {
            match current.take() {
                Some(mut open) => {
                    open.step.end_line = index + 1;
                    let mut prose = open.description.unwrap_or_default();
                    while prose.first().is_some_and(|p| p.text.trim().is_empty()) {
                        prose.remove(0);
                    }
                    while prose.last().is_some_and(|p| p.text.trim().is_empty()) {
                        prose.pop();
                    }
                    if let Some(first) = prose.first_mut() {
                        first.span.column +=
                            first.text.chars().count() - first.text.trim_start().chars().count();
                        first.text = first.text.trim_start().into();
                    }
                    if let Some(last) = prose.last_mut() {
                        last.text = last.text.trim_end().into();
                    }
                    open.step.description = prose
                        .iter()
                        .map(|p| p.text.as_str())
                        .collect::<Vec<_>>()
                        .join("\n");
                    open.step.prose = prose;
                    steps.push(open.step);
                }
                None => diagnostics.push(diagnostic(
                    "unexpected-end",
                    "`end` has no matching `begin`.",
                    span,
                )),
            }
            continue;
        }
        if let Some(open) = &mut current {
            if line.starts_with('+') || line.starts_with('-') {
                match parse_change(line, span, version) {
                    Ok(change) => open.step.changes.push(change),
                    Err(message) => diagnostics.push(diagnostic("change-syntax", message, span)),
                }
            } else if let Some(prose) = &mut open.description {
                prose.push(SourceText {
                    text: original.to_owned(),
                    span: Span {
                        column: 1,
                        length: original.chars().count(),
                        ..span
                    },
                });
            } else if let Some(value) = line.strip_prefix("title:") {
                if open.step.title.replace(value.trim().into()).is_some() {
                    diagnostics.push(diagnostic(
                        "duplicate-title",
                        "A step may have one `title:` field.",
                        span,
                    ));
                }
            } else if let Some(value) = line.strip_prefix("exclude-materials:") {
                if version != 2 {
                    diagnostics.push(diagnostic(
                        "exclude-materials-version",
                        "`exclude-materials:` requires format 2; migrate the guide first.",
                        span,
                    ));
                }
                if open.exclusion_seen {
                    diagnostics.push(diagnostic(
                        "duplicate-exclude-materials",
                        "A step may have one `exclude-materials:` field.",
                        span,
                    ));
                }
                open.exclusion_seen = true;
                match value.trim() {
                    "true" => open.step.exclude_materials = true,
                    "false" => open.step.exclude_materials = false,
                    _ => diagnostics.push(diagnostic(
                        "exclude-materials-value",
                        "`exclude-materials:` must be `true` or `false`.",
                        span,
                    )),
                }
            } else if let Some(value) = line.strip_prefix("description:") {
                open.description = Some(if value.trim().is_empty() {
                    Vec::new()
                } else {
                    vec![SourceText {
                        text: value.trim().into(),
                        span: Span {
                            column: span.column + "description:".len() + value.chars().count()
                                - value.trim_start().chars().count(),
                            length: value.trim().chars().count(),
                            ..span
                        },
                    }]
                });
            } else if !line.is_empty() {
                diagnostics.push(diagnostic(
                    "step-text",
                    "Start instructions with `description:`; use `+`/`-` for changes.",
                    span,
                ));
            }
        } else if line.is_empty() {
            continue;
        } else if !steps.is_empty() {
            diagnostics.push(diagnostic(
                "outside-step",
                "Expected `begin`; metadata belongs before the first step.",
                span,
            ));
        } else if let Some(value) = line.strip_prefix("title:") {
            if title.replace(value.trim().to_owned()).is_some() {
                diagnostics.push(diagnostic(
                    "duplicate-title",
                    "Duplicate document title.",
                    span,
                ));
            }
        } else if version == 2 && line.starts_with("name:") {
            let value = line[5..].trim();
            if name.replace(value.to_owned()).is_some() || value.is_empty() {
                diagnostics.push(diagnostic(
                    "guide-name",
                    "Use one nonempty top-level `name:` field.",
                    span,
                ));
            }
        } else if version == 2 && line.starts_with("requested-budget:") {
            let value = line[17..].trim();
            match value.parse::<u64>() {
                Ok(n) if n > 0 && value.bytes().all(|c| c.is_ascii_digit()) => {
                    if requested_budget.replace(n).is_some() {
                        diagnostics.push(diagnostic(
                            "requested-budget",
                            "Duplicate requested-budget field.",
                            span,
                        ));
                    }
                }
                _ => diagnostics.push(diagnostic(
                    "requested-budget",
                    "requested-budget must be a positive decimal integer.",
                    span,
                )),
            }
        } else if let Some(value) = line.strip_prefix("minecraft:") {
            if minecraft.replace(value.trim().to_owned()).is_some() {
                diagnostics.push(diagnostic(
                    "duplicate-version",
                    "Duplicate Minecraft version.",
                    span,
                ));
            }
        } else {
            diagnostics.push(diagnostic(
                "document-syntax",
                "Expected `minecraft:`, optional `title:`, or `begin`.",
                span,
            ));
        }
    }
    let eof = Span {
        line: last_line,
        column: 1,
        length: 1,
    };
    if !header_seen {
        diagnostics.push(diagnostic(
            "missing-header",
            "The document is empty; start with `mcguide 1`.",
            eof,
        ));
    }
    if let Some(open) = current {
        diagnostics.push(diagnostic(
            "unclosed-step",
            "This `begin` needs a matching `end`.",
            Span {
                line: open.step.start_line,
                ..eof
            },
        ));
    }
    if minecraft.is_none() {
        diagnostics.push(diagnostic(
            "missing-version",
            "Add `minecraft: 26.3` before the first step.",
            eof,
        ));
    }
    if steps.is_empty() {
        diagnostics.push(diagnostic(
            "missing-steps",
            "The guide needs at least one `begin`/`end` step.",
            eof,
        ));
    }
    let document = if diagnostics.is_empty() {
        Some(Document {
            version,
            name,
            requested_budget,
            title: title
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| "Untitled guide".into()),
            minecraft: minecraft.unwrap_or_default(),
            steps,
        })
    } else {
        None
    };
    ParseResult {
        document,
        diagnostics,
    }
}

pub(crate) fn escaped_prose(line: &str) -> Option<&str> {
    let value = line.strip_prefix('\\')?;
    (value.starts_with(['+', '-', '#']) || value == "begin" || value == "end").then_some(value)
}

fn parse_change(line: &str, span: Span, version: u8) -> Result<Change, String> {
    let operation = if line.starts_with('+') {
        Operation::Add
    } else {
        Operation::Remove
    };
    let (spec, coordinates) = line[1..]
        .split_once('@')
        .ok_or("Expected `+ block @ x,y,z` or `- block @ x,y,z`.")?;
    let spec = spec.trim();
    let marker = [("item", MarkerKind::Item), ("mob", MarkerKind::Mob)]
        .into_iter()
        .find_map(|(prefix, kind)| {
            spec.strip_prefix(prefix)
                .filter(|tail| tail.starts_with(char::is_whitespace))
                .map(|tail| (kind, tail))
        });
    let target =
        if let Some((kind, marker)) = marker {
            if version != 2 {
                return Err(format!(
                    "{} commands require format 2; migrate the guide first.",
                    kind.name()
                ));
            }
            let (name, quantity) =
                match marker.split_once('*') {
                    Some((name, value)) => {
                        let value = value.trim();
                        let quantity = value.parse::<u64>().ok().filter(|n| *n > 0)
                    .filter(|_| !value.is_empty() && value.bytes().all(|c| c.is_ascii_digit()))
                    .ok_or("Marker quantity must be a positive decimal integer within u64 range.")?;
                        (name.trim(), quantity)
                    }
                    None => (marker.trim(), 1),
                };
            if !valid_identifier(name) {
                return Err(format!(
                    "Invalid {} identifier `{name}`; marker commands accept plain IDs only.",
                    kind.name()
                ));
            }
            ChangeTarget::Marker {
                kind,
                id: canonical_id(name),
                quantity,
            }
        } else {
            let (name, properties) = if let Some((name, tail)) = spec.split_once('[') {
                let inner = tail
                    .strip_suffix(']')
                    .ok_or("Close block properties with `]`.")?;
                let mut properties = BTreeMap::new();
                if inner.is_empty() {
                    return Err("A property list needs key=value entries.".into());
                }
                for pair in inner.split(',') {
                    let (key, value) = pair
                        .split_once('=')
                        .ok_or("Properties use `key=value`, separated by commas.")?;
                    if !identifier_part(key.trim()) || !identifier_part(value.trim()) {
                        return Err("Invalid property name or value.".into());
                    }
                    if properties
                        .insert(key.trim().into(), value.trim().into())
                        .is_some()
                    {
                        return Err(format!("Duplicate property `{}`.", key.trim()));
                    }
                }
                (name.trim(), properties)
            } else {
                (spec, BTreeMap::new())
            };
            if !valid_identifier(name) {
                return Err(format!("Invalid block identifier `{name}`."));
            }
            ChangeTarget::Block(BlockState {
                id: canonical_id(name),
                properties,
            })
        };
    let coordinates = coordinates
        .trim()
        .strip_suffix(';')
        .unwrap_or(coordinates.trim());
    let mut regions = Vec::new();
    let mut offset = line.find('@').unwrap() + 1;
    // Account for whitespace removed before the first coordinate.
    offset += line[offset..].len() - line[offset..].trim_start().len();
    for position in coordinates.split(';') {
        let column = span.column + line[..offset].chars().count() + position.chars().count()
            - position.trim_start().chars().count();
        regions.push(crate::coordinates::region(
            position,
            Span {
                column,
                length: position.trim().chars().count(),
                ..span
            },
            version == 2,
        )?);
        offset += position.len() + 1;
    }
    Ok(Change {
        operation,
        target,
        regions,
        span,
    })
}

fn canonical_id(name: &str) -> String {
    if name.contains(':') {
        name.into()
    } else {
        format!("minecraft:{name}")
    }
}

pub(crate) fn valid_identifier(value: &str) -> bool {
    let parts: Vec<_> = value.split(':').collect();
    (parts.len() == 1 || parts.len() == 2)
        && parts.iter().all(|p| {
            !p.is_empty()
                && p.chars().all(|c| {
                    c.is_ascii_lowercase()
                        || c.is_ascii_digit()
                        || matches!(c, '_' | '-' | '.' | '/')
                })
        })
}
fn identifier_part(value: &str) -> bool {
    !value.is_empty()
        && value
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_')
}
