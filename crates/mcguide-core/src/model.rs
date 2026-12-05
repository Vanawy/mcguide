use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(
    Clone, Copy, Debug, Default, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize,
)]
#[serde(transparent)]
pub struct Position(pub [i32; 3]);

#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
pub struct Span {
    pub line: usize,
    pub column: usize,
    pub length: usize,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Severity {
    Error,
    Warning,
}

#[derive(Clone, Debug, Serialize)]
pub struct Diagnostic {
    pub severity: Severity,
    pub code: String,
    pub message: String,
    pub span: Span,
    pub step: Option<usize>,
    pub position: Option<Position>,
}

pub fn diagnostic(code: &str, message: impl Into<String>, span: Span) -> Diagnostic {
    Diagnostic {
        severity: Severity::Error,
        code: code.into(),
        message: message.into(),
        span,
        step: None,
        position: None,
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct BlockState {
    pub id: String,
    pub properties: BTreeMap<String, String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct PlacedBlock {
    pub pos: Position,
    pub state: BlockState,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Operation {
    Add,
    Remove,
}

#[derive(Clone, Debug)]
pub struct Change {
    pub operation: Operation,
    /// Only explicitly authored properties; removals treat these as guards.
    pub block: BlockState,
    pub positions: Vec<Position>,
    pub span: Span,
}

#[derive(Clone, Debug)]
pub struct Step {
    pub title: Option<String>,
    pub description: String,
    pub changes: Vec<Change>,
    pub start_line: usize,
    pub end_line: usize,
}

#[derive(Clone, Debug)]
pub struct Document {
    pub title: String,
    pub minecraft: String,
    pub steps: Vec<Step>,
}

#[derive(Clone, Debug)]
pub struct ParseResult {
    pub document: Option<Document>,
    pub diagnostics: Vec<Diagnostic>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum TextToken {
    Text {
        text: String,
    },
    Reference {
        id: String,
        label: String,
        kind: String,
        known: bool,
    },
}

#[derive(Clone, Debug, Serialize)]
pub struct CompiledStep {
    pub title: String,
    pub description: String,
    pub title_tokens: Vec<TextToken>,
    pub description_tokens: Vec<TextToken>,
    pub start_line: usize,
    pub end_line: usize,
    pub added: Vec<PlacedBlock>,
    /// Exact pre-removal states make replay reversible and ghosts faithful.
    pub removed: Vec<PlacedBlock>,
}

#[derive(Clone, Debug, Serialize)]
pub struct CompiledGuide {
    pub title: String,
    pub title_tokens: Vec<TextToken>,
    pub minecraft: String,
    pub steps: Vec<CompiledStep>,
}

#[derive(Clone, Debug, Serialize)]
pub struct Compilation {
    pub guide: Option<CompiledGuide>,
    pub diagnostics: Vec<Diagnostic>,
}

pub fn state_label(state: &BlockState) -> String {
    let id = state.id.strip_prefix("minecraft:").unwrap_or(&state.id);
    if state.properties.is_empty() {
        return id.into();
    }
    let props = state
        .properties
        .iter()
        .map(|(k, v)| format!("{k}={v}"))
        .collect::<Vec<_>>()
        .join(",");
    format!("{id}[{props}]")
}
