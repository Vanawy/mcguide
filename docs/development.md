# Local development

Run all commands from the repository root.

## Prerequisites

- Rust 1.95 or newer, with the `wasm32-unknown-unknown` target.
- Node.js 22.12+ or 24+.
- `wasm-bindgen-cli` matching the pinned Rust dependency, currently **0.2.130**.

## Start the app

1. Install the WASM target and matching binding generator:

   ```sh
   rustup target add wasm32-unknown-unknown
   cargo install wasm-bindgen-cli --version 0.2.130 --locked
   ```

2. Install frontend dependencies:

   ```sh
   npm --prefix web ci
   ```

3. Start the development server:

   ```sh
   npm --prefix web run dev
   ```

Open `http://127.0.0.1:5173/`. The dev command builds Rust/WASM before starting
Vite. The build helper also recognizes `.tools/bin/wasm-bindgen` when present.

Generated WASM bindings and binaries stay untracked. Cargo and npm lockfiles are
tracked inputs. For game assets and viewer controls, see the
[viewer guide](user-guide.md).

## Validate and inspect guides

```sh
cargo run -p mcguide-cli -- validate .agents/skills/mcguide/assets/example.mcguide
cargo run -p mcguide-cli -- validate path/to/build.mcguide --json
cargo run -p mcguide-cli -- snapshot path/to/build.mcguide 3
cargo run -p mcguide-cli -- migrate old.mcguide > migrated.mcguide
```

CLI step numbers are one-based. Validation exits 0 for valid guides, including
warnings; 1 for invalid guides; and 2 for usage or I/O failures. JSON validation
reports stay compact. `snapshot` intentionally emits the selected world and
changes.

Migration validates version 1 before conversion, preserves literal prose, emits
LF source to stdout, and leaves the input untouched. Use a different output path.

The default expansion budget is 100,000 raw visits across all steps.
`requested-budget:` requests review; only an explicitly approved `--budget N` or
browser Raise limit increases it for that guide/session.

The authoring skill's `scripts/validate.py` helper uses the same Rust validator
and resolves input paths before changing working directories. See the
[format reference](../.agents/skills/mcguide/references/format.md) for full rules.

## Run checks

Rust tests and static checks:

```sh
cargo test --workspace --locked
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
```

Build WASM and the frontend before running browser-module checks:

```sh
npm --prefix web run build
npm --prefix web run test:wasm
npm --prefix web run test:items
npm --prefix web run test:mobs
npm --prefix web run test:marker-facing
npm --prefix web run test:v2
npm --prefix web run test:workers
npm --prefix web run test:assets
npm --prefix web run test:presentation
```

For editor, pane, and orientation changes, also run the relevant checks:

```sh
npm --prefix web run test:editor
npm --prefix web run test:drafts
npm --prefix web run test:panes
npm --prefix web run test:orientation
npm --prefix web run test:slices
```

See [VERIFICATION.md](../VERIFICATION.md) for what has actually been checked and
the [browser fixture instructions](../web/scripts/fixtures/README.md) for rendered
regressions.

## Build for hosting

Deploy only a committed revision. Build release inputs from that revision and
record its full commit hash with the release. Commit and push require user
approval; deployment approval does not authorize either Git operation.

```sh
npm --prefix web run build
```

Serve `web/dist/` over HTTP(S). It contains static JavaScript, WASM, and the
renderer’s supplemental pack. Source code, local guides, game JARs, and resource
packs are not part of this distribution.

The optional official asset download contacts Mojang directly. Cached or local
assets work without that download; local files use browser file APIs.

Search and social metadata live in `web/index.html`; crawler files and the PNG
link preview live in `web/public/`. They target `https://mcguide.vanawy.dev/`.
If the public address changes, update the canonical/social URLs, sitemap,
`robots.txt`, and preview artwork together. Regenerate the PNG from its SVG source
with Noto Sans and Noto Sans Mono installed:

```sh
rsvg-convert web/src/assets/social-preview.svg -o web/public/social-preview.png
```

## Measure performance

```sh
cargo run --release -p mcguide-engine --example measure
```

This gives reproducible CPU/state measurements. Rendering performance also
depends on the build, resource pack, browser, and GPU.
