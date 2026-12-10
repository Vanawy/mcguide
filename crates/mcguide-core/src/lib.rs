//! Browser-independent MCGuide syntax, registry, and transactional compilation.
mod compile;
mod connections;
mod coordinates;
mod diagnostics;
mod markers;
mod migration;
mod model;
mod parser;
mod reader;
mod references;
mod registry;
mod resources;

pub use compile::{compile, compile_with_budget};
pub use connections::{RenderStates, has_automatic_connections, infer_wire, resolve_connections};
pub use migration::{Migration, migrate};
pub use model::*;
pub use parser::parse;
pub use reader::{ReaderChoice, ReaderChoices, normalize_choices, project_reader_states};
pub use references::text_tokens;
pub use registry::{CatalogEntry, Registry, registry};
pub use resources::{ResourceCount, ResourceSummary, ResourceSupply, resource_summary};
