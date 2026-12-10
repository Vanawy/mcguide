# Architecture

Rust owns the guide's domain rules and mutable build state. TypeScript owns
browser integration and display.

| Module           | Responsibility                                                                                                                    |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `mcguide-core`   | Format, registry, diagnostics, references, compilation, shared reader-choice resolution, static connection rules, resource counts |
| `mcguide-engine` | Standalone Bevy ECS, reversible step selection, logical/material summaries, reader render snapshots                               |
| `mcguide-cli`    | Local validation and inspectable JSON output using the same domain logic                                                          |
| `mcguide-wasm`   | Function-based Rust/browser boundary                                                                                              |
| `web`            | Text editor, local files/assets, DOM UI, and Three.js rendering                                                                   |

Application state uses ECS components, resources, and systems, not a hierarchy of
block or guide objects. The browser bridge owns library objects; it does not
duplicate format validation or replay.

Browser selection and thumbnail requests pass step indices and reader choices to
the Rust worker. Rust returns resolved geometry plus authored material groups
with full state and coordinate variants. TypeScript owns display grouping,
controls, labels/icons, and browser persistence.

Source-step recovery remains independent of the construction step displayed by a
combined group. Native/CLI snapshots retain logical blocks; reader projection
never changes ECS occupancy or source.

Slice inspection is browser view state: coordinate controls and tab recovery
live in `slice-state`/`slice-controls`, screen-space interaction in `slice-handles`,
box/cube geometry in `slice-gizmo`, and nearest-surface context composition in
`slice-compositor`. The viewport
rebuilds culled scenes through a latest-position queue, committing textured
updates while dragging. These modules consume Rust snapshots; they do not replay
steps, simulate blocks, resolve placeholders, or calculate resource requirements.

See the [product specification](../SPEC.md) for architectural requirements,
[glossary](../GLOSSARY.md) for domain terms, [roadmap](../IMPLEMENTATION.md) for
progress, and [UI conventions](../DESIGN.md) for the light theme shared across the
interface, editor, and viewport.
