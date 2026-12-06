//! Browser-independent MCGuide syntax, registry, and transactional compilation.
mod compile;
mod connections;
mod coordinates;
mod migration;
mod model;
mod parser;
mod references;
mod registry;
mod resources;

pub use compile::{compile, compile_with_budget};
pub use connections::{RenderStates, infer_wire, resolve_connections};
pub use migration::{Migration, migrate};
pub use model::*;
pub use parser::parse;
pub use references::text_tokens;
pub use registry::{CatalogEntry, Registry, registry};
pub use resources::{
    ReaderChoice, ReaderChoices, ResourceCount, ResourceSummary, normalize_choices,
    resource_summary,
};
