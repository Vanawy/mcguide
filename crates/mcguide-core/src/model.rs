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
    pub count: u64,
    pub examples: Vec<Position>,
}

pub fn diagnostic(code: &str, message: impl Into<String>, span: Span) -> Diagnostic {
    Diagnostic {
        severity: Severity::Error,
        code: code.into(),
        message: message.into(),
        span,
        step: None,
        position: None,
        count: 1,
        examples: Vec::new(),
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct BlockState {
    pub id: String,
    pub properties: BTreeMap<String, String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct PlacedBlock {
    pub pos: Position,
    pub state: BlockState,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum MaterialKind {
    Block,
    Item,
    Mob,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum MarkerKind {
    Item,
    Mob,
}
impl MarkerKind {
    pub fn name(self) -> &'static str {
        match self {
            Self::Item => "item",
            Self::Mob => "mob",
        }
    }
}
impl From<MarkerKind> for MaterialKind {
    fn from(kind: MarkerKind) -> Self {
        match kind {
            MarkerKind::Item => Self::Item,
            MarkerKind::Mob => Self::Mob,
        }
    }
}

/// Counted markers share an anchor without occupying its block cell.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct PlacedMarker {
    pub kind: MarkerKind,
    pub pos: Position,
    pub id: String,
    pub quantity: u64,
}

#[derive(Clone, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize)]
pub struct MarkerAnchor {
    pub kind: MarkerKind,
    pub pos: Position,
    pub id: String,
}

#[derive(Clone, Debug)]
pub enum ChangeTarget {
    Block(BlockState),
    Marker {
        kind: MarkerKind,
        id: String,
        quantity: u64,
    },
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Operation {
    Add,
    Remove,
}

#[derive(Clone, Debug)]
pub struct Change {
    pub operation: Operation,
    /// Block targets retain authored properties as removal guards; markers carry units.
    pub target: ChangeTarget,
    pub regions: Vec<Region>,
    pub span: Span,
}

#[derive(Clone, Debug)]
pub struct Step {
    pub title: Option<String>,
    pub exclude_materials: bool,
    pub description: String,
    pub prose: Vec<SourceText>,
    pub changes: Vec<Change>,
    pub start_line: usize,
    pub end_line: usize,
}

#[derive(Clone, Debug)]
pub struct Document {
    pub version: u8,
    pub name: Option<String>,
    pub requested_budget: Option<u64>,
    pub title: String,
    pub minecraft: String,
    pub steps: Vec<Step>,
}

#[derive(Clone, Debug)]
pub struct ParseResult {
    pub document: Option<Document>,
    pub diagnostics: Vec<Diagnostic>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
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
    Coordinate {
        label: String,
        min: Position,
        max: Position,
    },
}

#[derive(Clone, Debug, Serialize)]
pub struct CompiledStep {
    pub title: String,
    pub exclude_materials: bool,
    pub description: String,
    pub title_tokens: Vec<TextToken>,
    pub description_tokens: Vec<TextToken>,
    pub start_line: usize,
    pub end_line: usize,
    pub added: Vec<PlacedBlock>,
    /// Exact pre-removal states make replay reversible and ghosts faithful.
    pub removed: Vec<PlacedBlock>,
    pub markers_added: Vec<PlacedMarker>,
    pub markers_removed: Vec<PlacedMarker>,
}

#[derive(Clone, Debug, Serialize)]
pub struct CompiledGuide {
    pub version: u8,
    pub name: Option<String>,
    pub placeholders: Vec<String>,
    /// All authored item anchors keep visual layout stable across steps.
    pub marker_anchors: Vec<MarkerAnchor>,
    pub title: String,
    pub title_tokens: Vec<TextToken>,
    pub minecraft: String,
    pub steps: Vec<CompiledStep>,
}

#[derive(Clone, Debug, Serialize)]
pub struct Compilation {
    pub guide: Option<CompiledGuide>,
    pub diagnostics: Vec<Diagnostic>,
    pub version: Option<u8>,
    pub name: Option<String>,
    pub requested_budget: Option<String>,
    /// Decimal text keeps even enormous checked cuboid counts exact in JavaScript.
    pub operations: String,
}

pub const DEFAULT_BUDGET: u64 = 100_000;

#[derive(Clone, Debug)]
pub struct SourceText {
    pub text: String,
    pub span: Span,
}

#[derive(Clone, Copy, Debug)]
pub struct Region {
    pub min: Position,
    pub max: Position,
    pub span: Span,
    pub identical_corners: bool,
}

impl Region {
    pub fn volume(&self) -> u128 {
        (0..3)
            .map(|a| (i64::from(self.max.0[a]) - i64::from(self.min.0[a]) + 1) as u128)
            .product()
    }

    /// Called only after the complete document passes its expansion-budget check.
    pub fn positions(&self) -> impl Iterator<Item = Position> + use<> {
        let (min, max) = (self.min.0, self.max.0);
        (min[0]..=max[0]).flat_map(move |x| {
            (min[1]..=max[1]).flat_map(move |y| (min[2]..=max[2]).map(move |z| Position([x, y, z])))
        })
    }
}

pub fn is_placeholder(id: &str) -> bool {
    id.starts_with("placeholder:")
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
