# MCGuide

A local-first Minecraft Java build-guide viewer and text editor. Guides use explicit `begin`/`end` steps with additions, removals, optional instructions, and material references.

## AI usage disclosure

<a href="https://0rwx.com/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="web/src/assets/ai-x-dark.svg">
    <img src="web/src/assets/ai-x-light.svg" width="28" height="28" alt="AI:X icon">
  </picture>
  <strong>AI:X — EXECUTE / AI made</strong>
</a>

AI tools generated substantial portions of the implementation, tests, and documentation under human direction. The selected [0rwx](https://0rwx.com/) level describes human curation of AI-generated work rather than full human review of the generated code.

The AI:X icon shows a short, nonblocking AI usage tip, also offered on first opening. **About → AI usage** opens the full disclosure; About also links to GitHub and vanawy.dev. The full window is not shown automatically. The tip remembers the current notice on that browser. Local guide files and game assets are processed on your device, and the app does not call an AI service. Optional Open URL contacts the displayed host only after you choose Load; shared links disclose their guide text to anyone holding the link.

The product specification is [SPEC.md](SPEC.md). The [implementation roadmap](IMPLEMENTATION.md) records current progress.

## Architecture

| Module | Responsibility |
| --- | --- |
| `mcguide-core` | Format, registry, diagnostics, references, compilation, shared reader-choice resolution, static connection rules, resource counts |
| `mcguide-engine` | Standalone Bevy ECS, reversible step selection, logical/material summaries, reader render snapshots |
| `mcguide-cli` | Local validation and inspectable JSON output using the same domain logic |
| `mcguide-wasm` | Function-based Rust/browser boundary |
| `web` | Text editor, local files/assets, DOM UI, and Three.js rendering |

Application state uses ECS components/resources and systems, not a hierarchy of block or guide objects. The browser bridge owns library objects; it does not duplicate format validation or replay.

Browser selection and thumbnail requests pass step indices and reader choices to
the Rust worker. Rust returns resolved geometry plus authored material groups
with full state/coordinate variants. TypeScript owns display grouping, controls,
labels/icons, and browser persistence. Source-step recovery remains independent
of the construction step displayed by a combined group. Native/CLI snapshots
retain logical blocks; reader projection never changes ECS occupancy or source.

## Format and AI authoring

New guides use `mcguide 2`, with inclusive cuboid ranges, clickable description coordinates, and independent `placeholder:` materials. Optional `name:` suggests a filename. Reader substitutions stay local and never change the guide source.

Read the [format reference](.agents/skills/mcguide/references/format.md) or start with the [example guide](.agents/skills/mcguide/assets/example.mcguide).

The [bridge example](examples/bridge.mcguide) demonstrates ranges, temporary supports, coordinate targets, and two configurable materials.

The portable [mcguide skill](.agents/skills/mcguide/SKILL.md) lives in this repository. Copy its whole directory into an agent's skill directory to retain the references and example. Within this repository, compatible agents can discover it directly.

## Local development

Requires a current stable Rust toolchain (Rust 1.95+), the `wasm32-unknown-unknown` target, Node.js 22.12+ or 24+, and `wasm-bindgen-cli` matching the pinned Rust dependency.

Run from the project root:

```sh
cargo install wasm-bindgen-cli --version 0.2.130 --locked
npm --prefix web ci
npm --prefix web run dev
```

The dev command builds Rust/WASM before starting Vite. Its default local address is `http://127.0.0.1:5173/`. The build helper also recognizes a project-local `.tools/bin/wasm-bindgen` when present. Generated WASM bindings and binaries stay untracked; the Cargo and npm lockfiles are tracked inputs.

Choose **Download game assets** to fetch Java 26.3 models and textures directly from Mojang (about 42 MB), with progress, cancellation, and official checksum verification. Assets are cached in your browser when **Remember assets on this device** is enabled, so later visits do not need another game-file download. The download uses Mojang's official servers; game files are not bundled with MCGuide or hosted by the app. Minecraft's [EULA](https://www.minecraft.net/en-us/eula) applies.

**Use local files…** remains available for an offline JAR or a complete asset ZIP. Resource-pack ZIP overlays are optional; the first selected overlay has highest priority. For a PrismLauncher install, the client JAR is normally under its shared `libraries/com/mojang/minecraft/26.3` directory rather than the instance's Minecraft folder.

Use the step cards or Previous/Next to navigate. Click the orientation gizmo to snap to a flat view. **Slices** exposes independent axis ranges; **Highlight changes** shows additions and exact removed-state ghosts. Source editing is text-only; Ctrl+Space opens autocomplete. Description prose is highlighted blue, including field-like lines after `description:`; step fields must go before it. **Editor → Toggle line comment** or **Ctrl+/** (**Cmd+/** on Mac) comments/uncomments the current line or selected lines with `#`. The **Editor** menu also exposes history, search, Go to line, folding, and display-only step numbers. **O** toggles the origin marker; **Alt+4** opens Placeholders. **Resources** lists additional requirements with temporary blocks or final-build counts. Optional step-level `exclude-materials: true` describes already-available blocks: released stock is reused, excluded steps supply only shortfalls, and later supplies do not erase earlier needs. Final-build counts credit supplied stock; unresolved supplies are identified separately in Resources and Copy list. Counts describe block cells, not inventory/crafting amounts.

**View → Combine instruction-only steps** is on by default. Preparation steps join the next construction step, shown as a range such as **Steps 1–3**; final notes join the last construction step. Every instruction and original source step is retained. Material rows combine different states of the same block, with each state's properties and coordinates in the expanded details.

Prefer concise wire placements such as `+ redstone_wire @ 0,1,0..4,1,0`: omitted directional connections are inferred using Java 26.3 static neighbor rules. Explicit directions override inference. Power defaults to 0 or the authored value; the viewer does not simulate circuits or ticks.

## Validate and inspect guides

```sh
cargo run -p mcguide-cli -- validate .agents/skills/mcguide/assets/example.mcguide
cargo run -p mcguide-cli -- validate path/to/build.mcguide --json
cargo run -p mcguide-cli -- snapshot path/to/build.mcguide 3
cargo run -p mcguide-cli -- migrate old.mcguide > migrated.mcguide
```

Migration validates version 1 before conversion, preserves literal prose, emits LF source to stdout, and leaves the input untouched. Valid older local files/recovered drafts migrate in memory with notice; saving remains explicit. The default expansion budget is 100,000 raw visits across all steps. `requested-budget:` requests review; only an explicit approved `--budget N` or browser Raise limit increases it for that guide/session.

CLI step numbers are one-based. Validation exits 0 for valid guides (including warnings), 1 for invalid guides, and 2 for usage/I/O failures. JSON validation reports stay compact; `snapshot` intentionally emits the selected world and changes. The skill's `scripts/validate.py` helper uses this same validator and resolves input paths before changing working directories.

## Checks and production build

```sh
cargo test --workspace --locked
npm --prefix web run build
npm --prefix web run test:wasm
npm --prefix web run test:v2
npm --prefix web run test:workers
npm --prefix web run test:assets
npm --prefix web run test:presentation
```

The build produces a static distribution in `web/dist`; serve it over HTTP(S). It bundles JavaScript, WASM, and the renderer's supplemental pack. The optional official game-asset download contacts Mojang directly; cached or local assets work without that download. Local game JARs and guide files are read through browser file APIs. In-place saving is used when available; other browsers download a copy.

For reproducible CPU/state measurements, run `cargo run --release -p mcguide-engine --example measure`. Rendering performance still depends on the build, resource pack, browser, and GPU. See [VERIFICATION.md](VERIFICATION.md) for what has actually been checked.

Game assets are user-selected local files. They are not committed or redistributed with the application.

## Share and load guides

**File → Copy share link** validates the current source, prepares an embedded snapshot, and displays its complete URL. URLs above 8,000 characters offer an explicit long-link copy; downloading `.mcguide` is recommended for compatibility. Source, comments, and formatting are preserved; Minecraft assets and reader choices are excluded. The app must be hosted somewhere recipients can reach. Encoding is not encryption, and edits do not update previously shared links.

**File → Open URL…** accepts a direct public HTTPS text URL, shows its host, and waits for Load. The host must allow browser CORS access; redirects and obvious local/private destinations are rejected. This reduces local targeting but does not guarantee DNS isolation. Remote downloads and embedded decoding have Cancel and no application byte/time caps; guide expansion still requires budget approval. Imports protect unsaved work and only replace the active guide after successful validation/acceptance.

## Follow-up

The viewer uses a light theme with shared colors across the interface, source editor, and 3D viewport. See [DESIGN.md](DESIGN.md) for UI conventions and [VERIFICATION.md](VERIFICATION.md) for remaining browser verification.
