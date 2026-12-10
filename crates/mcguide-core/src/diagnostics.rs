use crate::*;
use std::collections::HashMap;

/// Bound diagnostic memory independently of expanded input.
#[derive(Default)]
pub(crate) struct Issues {
    entries: Vec<Diagnostic>,
    keys: HashMap<(usize, usize, String, bool), Option<usize>>,
    pub(crate) errors: bool,
    suppressed: u64,
    suppressed_occurrences: u64,
}
impl Issues {
    pub(crate) fn push(&mut self, d: Diagnostic) {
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
    pub(crate) fn at(
        &mut self,
        code: &str,
        message: String,
        span: Span,
        step: usize,
        pos: Position,
    ) {
        let mut d = diagnostic(code, message, span);
        d.step = Some(step);
        d.position = Some(pos);
        d.examples.push(pos);
        self.push(d);
    }
    pub(crate) fn warning(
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
    pub(crate) fn finish(mut self) -> Vec<Diagnostic> {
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
