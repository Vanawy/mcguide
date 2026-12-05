//! Browser-independent MCGuide syntax, registry, and transactional compilation.
mod compile;
mod model;
mod parser;
mod references;
mod registry;

pub use compile::compile;
pub use model::*;
pub use parser::parse;
pub use references::text_tokens;
pub use registry::{CatalogEntry, Registry, registry};
