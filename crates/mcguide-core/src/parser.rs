use crate::*;
use std::collections::BTreeMap;

struct OpenStep {
    step: Step,
    description: Option<Vec<String>>,
}

pub fn parse(source: &str) -> ParseResult {
    let mut diagnostics = Vec::new();
    let mut title = None;
    let mut minecraft = None;
    let mut steps = Vec::new();
    let mut current: Option<OpenStep> = None;
    let mut header_seen = false;
    let mut last_line = 1;

    for (index, original) in source.lines().enumerate() {
        let line = original.trim();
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
            if line != "mcguide 1" {
                diagnostics.push(diagnostic(
                    "format-version",
                    "Expected `mcguide 1` as the first content line.",
                    span,
                ));
            }
            continue;
        }
        if let Some(open) = &mut current {
            if let Some(prose) = &mut open.description {
                if let Some(literal) = escaped_prose(line) {
                    prose.push(literal.into());
                    continue;
                }
            }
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
                        description: String::new(),
                        changes: Vec::new(),
                        start_line: index + 1,
                        end_line: index + 1,
                    },
                    description: None,
                });
            }
            continue;
        }
        if line == "end" {
            match current.take() {
                Some(mut open) => {
                    open.step.end_line = index + 1;
                    open.step.description = open
                        .description
                        .unwrap_or_default()
                        .join("\n")
                        .trim()
                        .into();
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
                match parse_change(line, span) {
                    Ok(change) => open.step.changes.push(change),
                    Err(message) => diagnostics.push(diagnostic("change-syntax", message, span)),
                }
            } else if let Some(prose) = &mut open.description {
                prose.push(original.to_owned());
            } else if let Some(value) = line.strip_prefix("title:") {
                if open.step.title.replace(value.trim().into()).is_some() {
                    diagnostics.push(diagnostic(
                        "duplicate-title",
                        "A step may have one `title:` field.",
                        span,
                    ));
                }
            } else if let Some(value) = line.strip_prefix("description:") {
                open.description = Some(if value.trim().is_empty() {
                    Vec::new()
                } else {
                    vec![value.trim().into()]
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

fn escaped_prose(line: &str) -> Option<&str> {
    let value = line.strip_prefix('\\')?;
    (value.starts_with(['+', '-', '#']) || value == "begin" || value == "end").then_some(value)
}

fn parse_change(line: &str, span: Span) -> Result<Change, String> {
    let operation = if line.starts_with('+') {
        Operation::Add
    } else {
        Operation::Remove
    };
    let (spec, coordinates) = line[1..]
        .split_once('@')
        .ok_or("Expected `+ block @ x,y,z` or `- block @ x,y,z`.")?;
    let spec = spec.trim();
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
    let id = if name.contains(':') {
        name.into()
    } else {
        format!("minecraft:{name}")
    };
    let coordinates = coordinates
        .trim()
        .strip_suffix(';')
        .unwrap_or(coordinates.trim());
    let mut positions = Vec::new();
    for position in coordinates.split(';') {
        let parts = position.split(',').map(str::trim).collect::<Vec<_>>();
        if parts.len() != 3 {
            return Err(format!(
                "Expected three integer coordinates; found `{}`.",
                position.trim()
            ));
        }
        let mut values = [0; 3];
        for (i, part) in parts.iter().enumerate() {
            values[i] = part.parse::<i32>().map_err(|_| {
                format!(
                    "Coordinate `{part}` must be an integer between {} and {}.",
                    i32::MIN,
                    i32::MAX
                )
            })?;
        }
        positions.push(Position(values));
    }
    Ok(Change {
        operation,
        block: BlockState { id, properties },
        positions,
        span,
    })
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
