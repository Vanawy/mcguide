# Implementation roadmap

The approved specification is [SPEC.md](SPEC.md). Work is local; commits and pushes require user approval.

1. **Workspace and contracts — complete.** Native Rust core, ECS engine, validator CLI, WASM adapter, and TypeScript browser shell. Parsing/replay are independently testable.
2. **Format and validation — complete.** Agreed grammar, pinned Java registry, references, transactional guide compilation, and conflict diagnostics. The shipped skill example validates through the CLI.
3. **ECS and browser bridge — complete.** Reversible step selection, stable snapshots, material summaries, and native/WASM contract checks.
4. **Viewer and editor — implemented.** Local assets, Minecraft geometry, orientation gizmo, slice ranges, overlays, lazy thumbnails, docked instructions, folding, and icon autocomplete. The user confirmed asset rendering; the full interaction matrix still needs manual verification.
5. **Verification and follow-up — initial checks complete.** Automated checks, native performance measurement, and the skill's real-validator authoring trial pass. Browser automation was unavailable; the user confirmed asset rendering. Broader manual interaction/GPU checks remain documented in VERIFICATION.md. The light theme and a user-directed UX refinement pass are implemented; rendered review and broader interaction checks remain open.

Tests follow the source-to-validated-guide/replay seam from the spec. The roadmap tracks deliverable slices rather than one task for every file.
