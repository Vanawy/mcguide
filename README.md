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

The app's AI usage link opens the disclosure window, which is also shown on first opening. Continuing remembers the notice on that browser; an updated notice is shown again. The window links to the framework. Guide files and game assets stay local, and the app does not call an AI service.

The product specification is [SPEC.md](SPEC.md). The [implementation roadmap](IMPLEMENTATION.md) records current progress.

## Architecture

| Module | Responsibility |
| --- | --- |
| `mcguide-core` | Format, registry, diagnostics, references, transactional guide compilation |
| `mcguide-engine` | Standalone Bevy ECS, reversible step selection, render snapshots |
| `mcguide-cli` | Local validation and inspectable JSON output using the same domain logic |
| `mcguide-wasm` | Function-based Rust/browser boundary |
| `web` | Text editor, local files/assets, DOM UI, and Three.js rendering |

Application state uses ECS components/resources and systems, not a hierarchy of block or guide objects. The browser bridge owns library objects; it does not duplicate format validation or replay.

## Format and AI authoring

Read the [format reference](.agents/skills/mcguide/references/format.md) or start with the [example guide](.agents/skills/mcguide/assets/example.mcguide).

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

Choose **Game assets**, select your Java 26.3 client JAR, and optionally add resource-pack ZIPs. First selected overlay has highest priority. For a PrismLauncher install, the client JAR is normally under its shared `libraries/com/mojang/minecraft/26.3` directory rather than the instance's Minecraft folder.

Use the step cards or Previous/Next to navigate. Click the orientation gizmo to snap to a flat view. **Slices** exposes independent axis ranges; **Highlight changes** shows additions and exact removed-state ghosts. Source editing is text-only; Ctrl+Space opens autocomplete, and Fold/Unfold collapses explicit step bodies.

## Validate and inspect guides

```sh
cargo run -p mcguide-cli -- validate .agents/skills/mcguide/assets/example.mcguide
cargo run -p mcguide-cli -- validate path/to/build.mcguide --json
cargo run -p mcguide-cli -- snapshot path/to/build.mcguide 3
```

CLI step numbers are one-based. Validation exits 0 for valid guides (including warnings), 1 for invalid guides, and 2 for usage/I/O failures. JSON validation reports stay compact; `snapshot` intentionally emits the selected world and changes. The skill's `scripts/validate.py` helper uses this same validator and resolves input paths before changing working directories.

## Checks and production build

```sh
cargo test --workspace --locked
npm --prefix web run build
npm --prefix web run test:wasm
```

The build produces a static distribution in `web/dist`; serve it over HTTP(S). It bundles JavaScript, WASM, and the renderer's supplemental pack, so loading the app does not require fetching assets from a third-party CDN. Local game JARs and guide files are read through browser file APIs. In-place saving is used when available; other browsers download a copy.

For reproducible CPU/state measurements, run `cargo run --release -p mcguide-engine --example measure`. Rendering performance still depends on the build, resource pack, browser, and GPU. See [VERIFICATION.md](VERIFICATION.md) for what has actually been checked.

Game assets are user-selected local files. They are not committed or redistributed with the application.

## Follow-up

The viewer uses a light theme with shared colors across the interface, source editor, and 3D viewport. See [DESIGN.md](DESIGN.md) for UI conventions and [VERIFICATION.md](VERIFICATION.md) for remaining browser verification.
