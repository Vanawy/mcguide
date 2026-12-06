use crate::{Compilation, compile_with_budget};
use serde::Serialize;

#[derive(Serialize)]
pub struct Migration {
    pub source: Option<String>,
    pub compilation: Compilation,
    pub changed: bool,
    pub notices: Vec<String>,
}

/// Original-version validation must precede conversion.
pub fn migrate(source: &str, budget: u64) -> Migration {
    let compilation = compile_with_budget(source, budget);
    if compilation.guide.is_none() {
        return Migration {
            source: None,
            compilation,
            changed: false,
            notices: vec!["Fix validation errors before migrating an older guide.".into()],
        };
    }
    let legacy = compilation.version == Some(1);
    let mut edits = Vec::<(usize, usize, String)>::new();
    if legacy {
        let mut offset = 0;
        let mut header = false;
        let mut in_step = false;
        let mut description = false;
        for original in source.split_inclusive('\n') {
            let line = if offset == 0 {
                original.trim_start_matches('\u{feff}')
            } else {
                original
            }
            .trim();
            if line.is_empty() || line.starts_with('#') {
                offset += original.len();
                continue;
            }
            if !header {
                let at = original.find("mcguide 1").unwrap() + "mcguide ".len();
                edits.push((offset + at, 1, "2".into()));
                header = true;
            } else {
                let escaped = description && crate::parser::escaped_prose(line).is_some();
                if !escaped && line == "begin" {
                    in_step = true;
                    description = false;
                } else if !escaped && line == "end" {
                    in_step = false;
                    description = false;
                } else if in_step && (escaped || (!line.starts_with(['+', '-']) && description)) {
                    let start = if escaped {
                        original.find('\\').unwrap() + 1
                    } else {
                        0
                    };
                    for c in crate::coordinates::candidates(&original[start..]) {
                        edits.push((offset + start + c.marker, 0, "\\".into()));
                    }
                } else if in_step && line.starts_with("description:") {
                    description = true;
                    let start = original.find("description:").unwrap() + "description:".len();
                    for c in crate::coordinates::candidates(&original[start..]) {
                        edits.push((offset + start + c.marker, 0, "\\".into()));
                    }
                }
            }
            offset += original.len();
        }
    }
    let mut converted = source.to_owned();
    for (at, length, insert) in edits.into_iter().rev() {
        converted.replace_range(at..at + length, &insert);
    }
    converted = converted.replace("\r\n", "\n");
    let changed = converted != source;
    let result = compile_with_budget(&converted, budget);
    let mut notices = Vec::new();
    if legacy {
        notices.push("Migrated to mcguide 2 in memory; save explicitly to keep it.".into());
    }
    if source.contains("\r\n") {
        notices.push("Normalized line endings to LF; the original file was not written.".into());
    }
    Migration {
        source: result.guide.is_some().then_some(converted),
        compilation: result,
        changed,
        notices,
    }
}
