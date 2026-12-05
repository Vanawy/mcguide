# Minecraft Build Guide Viewer

Status: approved in the product interview on 2026-12-05; implementation and verification are tracked in IMPLEMENTATION.md.

## Problem statement

A Minecraft build is easier to reproduce when its construction is explained as a sequence of changes. A finished schematic alone does not capture temporary supports, replacements, removals, or instructions between placements. The viewer must make those changes understandable from outside and inside a complicated build, while keeping the guide easy for a human or AI to edit as text.

## Solution

A local-first browser application for Minecraft Java Edition. An editable `.mcguide` document contains ordered steps with explicit additions and removals, optional titles, and optional descriptions. Each step has a preview of the accumulated build after that step. A change overlay distinguishes additions from removed-block ghosts.

The main viewport supports free 3D navigation, a Blender/Godot-style orientation gizmo, orthographic views, and axis-aligned slice ranges. A docked, collapsible instruction panel below the viewport presents instructions, material icons, changes, and coordinates. Source editing includes step folding, diagnostics, and icon-bearing autocomplete. Build geometry is edited through source text.

The initial game target is Java **26.3**. The user supplies a local client JAR as baseline assets; ordinary Java resource-pack ZIPs can override those assets. Guide files and game assets are processed locally.

## User stories

### Opening and editing

1. As a guide reader, I want to open a local `.mcguide` file so that I can follow it without uploading it.
2. As a guide author, I want to edit the source and save it locally so that I can maintain guides with ordinary text tools.
3. As a guide author, I want to fold complete `begin`/`end` steps so that a long document remains navigable.
4. As a guide author, I want autocomplete for block names, properties, property values, and text references, with matching icons, so that I can author valid instructions without memorizing IDs.
5. As a guide author, I want precise errors while the last valid preview stays visible so that mistakes do not destroy my working context.

### Following construction

1. As a builder, I want to select a step or move backward and forward so that I can follow construction at my own pace.
2. As a builder, I want every step to have a cumulative preview so that I understand the expected result at that point.
3. As a builder, I want to toggle additions and removal ghosts so that replacements and temporary blocks are clear.
4. As a builder, I want titles and descriptions to display readable block/item names with icons so that I can identify the intended material quickly.
5. As a guide author, I want instruction-only steps so that waiting, checking, and explanations can appear at the correct point in the sequence.

### Inspecting space and assets

1. As a builder, I want to orbit, pan, zoom, and frame the build so that I can examine its geometry.
2. As a builder, I want to click an orientation gizmo and switch projection so that I can inspect flat top, bottom, and side views.
3. As a builder, I want single-layer and range slices along X, Y, and Z so that I can inspect interior construction.
4. As a builder, I want to use my local game assets and optional resource packs so that the preview matches my Minecraft appearance.
5. As an AI-assisted author, I want a reusable format skill and the same validator the viewer uses so that generated guides follow the actual format and replay rules.

## Format contract

The authoritative, portable syntax reference is [the mcguide format reference](.agents/skills/mcguide/references/format.md). The [example guide](.agents/skills/mcguide/assets/example.mcguide) demonstrates additions, a guarded replacement, icon references, and an instruction-only step.

The agreed essentials are:

- Explicit, non-nested `begin` and `end` markers delimit each step. Step numbering is derived from source order.
- `title:` and `description:` are optional. Titles precede descriptions. After `description:`, ordinary lines are description text; change lines and whole-line `#` comments are excluded. There is no `|` marker.
- `+ block[properties] @ x,y,z; x,y,z` adds blocks, and `- block[properties] @ ...` removes them. Short IDs imply the `minecraft` namespace.
- Additions fill unspecified properties with version-specific defaults. Ordinary removals need only a block ID and position; optional explicit properties act as guards. The engine captures the actual removed state for replay/ghosts. Removing and adding at the same coordinate expresses replacement.
- Text references such as `[redstone]` display a readable name followed by an icon. References resolve items first and blocks second; commands require actual block IDs. Unknown references are warnings; unknown command blocks are errors.

## Viewer and editor behavior

### Viewport and slices

The viewport provides orbit, pan, zoom, frame-build, adjacent Perspective/Orthographic mode buttons, and a clickable orientation gizmo without an opaque backplate. Checked items in the View menu reflect whether Slices, Instructions, and Source are open. Alt+1, Alt+2, and Alt+3 toggle these panes respectively, including during source editing; dialog input takes precedence. Projection, frame-build, and highlight controls share the application header instead of a separate viewport toolbar. Clicking a cardinal direction snaps to its orthographic view; subsequent orbiting remains available. Camera controls operate on viewing only.

Slice controls expose inclusive minimum/maximum block coordinates along X, Y, and Z, with sliders and numeric input. Axis buttons display only X, Y, or Z in red, green, and blue; full direction names remain in tooltips and accessible labels. Equal bounds select one layer; ranges reveal a slab or box. A reset restores the whole build. Slices remain independent of camera rotation and persist while changing steps. The app must rebuild visibility/culling so newly exposed faces are visible. Slicing does not change stored block states or exported guide text.

Additions use a green overlay; removals use distinguishable red ghosts from the previous snapshot, including the removed block's previous state. Replacements show both without an unreadable coplanar artifact. Overlays respect the active slices. Operation signs, material names, and quantities remain in the instruction log; the viewport omits the redundant Added/Removed legend. A toggle hides change overlays, with a visible `H` key hint. The shortcut operates outside text fields, source editing, menus, and dialogs.

### Step navigation and log

Selecting a step updates the main preview, source context, instructions, and change log. Previous/next controls, a single step count, a hollow progress ring, and Collapse share the instructions header, replacing the separate navigation footer. Navigation remains available when the instruction body is collapsed and does not interfere with text editing shortcuts. The step rail begins with the guide title and a compact row containing the step count and total changes; the target Java version appears beside the filename. Each step has a lazily generated, cached cumulative thumbnail. Proposed default: thumbnails use a consistent overview camera; the selected viewport keeps its own camera and slicing controls.

The build log is a collapsible instruction panel docked below the viewport at all window sizes, so it does not cover the build. It shows the selected step's rendered title/description and groups additions/removals by material with icons, quantities, and expandable coordinates. Instruction-only steps have unchanged geometry and an empty change list. Missing titles fall back to `Step N`, using one-based user-facing numbering.

### Source editor

The editor folds complete step bodies and shows useful step labels when folded. It provides syntax highlighting, line/column diagnostics, and autocomplete with icons in title/description references and block positions in change commands. Property autocomplete supplies valid keys and values for the chosen block. The same IDs, labels, and icon cache back both editor suggestions and rendered text. Existing editor undo/redo and unsaved-change protection remain available.

Changes trigger debounced validation of the complete guide. A new valid document replaces the active guide atomically. An invalid edit keeps the previous valid document/preview and visibly marks it as outdated. On an initially invalid file, show diagnostics without manufacturing a partial valid preview. Reference warnings do not prevent display. Format versions or game versions outside the implemented contract produce explicit diagnostics.

### Local files and assets

Group File, View, and Assets menus beside the current filename. File provides Open, Save, and Save As; View contains pane visibility toggles; Assets provides Update assets. Use browser local-file APIs for Open, Save, and Save As where supported. Provide file-input and download fallbacks where in-place saving is unavailable. The UI distinguishes a saved file from a downloaded copy, and protects unsaved source when replacing a guide.

Baseline assets come from a user-selected Java 26.3 client JAR. Optional ordinary Java resource-pack ZIPs override it using library-defined pack precedence. Asset changes rebuild scenes and invalidate affected icons/thumbnails. Reuse local assets/preferences through browser storage or remembered handles where supported; storage denial, missing permissions, or quota exhaustion must leave file selection usable. Clearing remembered assets is available.

No guide/game-asset upload, account, application backend, or runtime asset-fetch service is required. A static local development server is permitted; “no server” means no application backend. A built static distribution contains its own application dependencies. Before assets load, show a clear asset-selection state; missing individual assets produce visible fallbacks and warnings.

## Implementation decisions

### Architecture

- **Rust/WASM owns the domain:** parsing, the pinned Java registry, normalization, diagnostics, guide compilation, cumulative state, step selection, diffs, and material/change summaries.
- **Standalone `bevy_ecs` owns mutable build state:** block-position/state components and resources for guide, selection, and view inputs; scheduled systems apply validated changes. Prefer functions and data over application class hierarchies.
- **A small TypeScript bridge owns browser integration:** the text editor, local file APIs, accessible DOM controls, Three.js objects, camera controls, and `block-model-renderer` integration. It consumes Rust outputs rather than reimplementing replay or validation.
- **Human maintenance is a first-class constraint:** separate format/validation from ECS orchestration and browser rendering, use explicit types and errors, document non-obvious invariants, and keep public boundaries small. The parser and validator remain testable without a browser/GPU.
- **Shared authoring tooling:** provide a read-only local validator with human and machine-readable diagnostics, backed by the same Rust logic as the app. Ship an automatically discoverable AI skill with the syntax reference and an example guide. Keep one authoritative format reference rather than a second AI-specific grammar.

### State and rendering

Use sparse positions and normalized block states. Reversible deltas and bounded checkpoints should support scrubbing without storing a complete world copy for every step. Moving backward must restore exact previous states. Avoid crossing WASM per block per animation frame; transfer render data when relevant state changes. Measure the data bridge and thumbnail generation against the target workload.

Use `block-model-renderer` for resource preparation and Minecraft scene geometry, Three.js for display, and existing camera/gizmo controls. Keep the cumulative scene and change overlays separate so scene optimization does not prevent highlighting individual changes. Avoid relying on changing arbitrary optimized special-model materials in place.

Registry data and dependencies are pinned and shipped locally. Java 26.3 block/property defaults and item/block IDs can be sourced from version-tagged `mcmeta` reports. Validation uses that explicit registry; changing a texture pack does not expand valid game content. Texture loading and static display do not imply simulation of Minecraft's placement updates, redstone, fluids, or neighbor-state changes.

## Testing decisions

The primary seam is the Rust **source-to-validated-guide/replay** interface, reused by the browser and validator. Tests assert observable snapshots, deltas, and diagnostics rather than internal ECS layouts or parser implementation details.

1. Valid fixtures cover optional metadata, multiline descriptions, comments, escaped prose, references, negative coordinates, grouped coordinates, default properties, guarded removals, replacements, and instruction-only steps.
2. Invalid fixtures cover unbalanced/nested step markers, malformed positions, invalid IDs/properties, duplicate changes, additions onto occupied cells, absent removals, and property conflicts. Diagnostics identify source location, step, coordinate, and expected/actual state where relevant.
3. Replay checks compare direct step selection, forward progression, and backward progression. Rejected edits never replace the last valid guide. Description references cannot change build state.
4. Browser checks cover text editing/folding/autocomplete, actual asset loading, step navigation, thumbnails, icons, orientation snapping, slice cut faces, highlight toggling, removed ghosts, local saving/fallbacks, and resource-pack switching. Test representative non-cube/directional blocks, transparent blocks, and connected states.
5. Measure desktop responsiveness/memory with approximately 100,000 blocks and 500 steps, treating these as design targets rather than guaranteed limits. Use lazy thumbnails, bounded caches, and appropriate background work. Validate the shipped skill's examples with the production validator and forward-test authoring from the skill.

## Acceptance criteria

### Format and authoring

- The example guide parses, validates, and replays with its instruction-only step intact.
- Replacement operations validate against the pre-step world even when additions are written before removals; there is no silent overwrite.
- Folded steps remain identifiable, and icon-bearing autocomplete inserts valid source syntax.
- Rendered references work in both titles and descriptions. Unknown references stay visible as warnings and placeholders.
- The AI skill can be copied to another agent environment with its supporting files and does not depend on a personal absolute path.

### Viewing and local operation

- Every selected step displays its cumulative result, and every step can obtain a preview thumbnail.
- The gizmo, free navigation, projection toggle, and X/Y/Z range slices work together while preserving selected-step state.
- Exposed slice faces, added-block highlights, and removed-block ghosts remain correct after step changes and camera movement.
- A local baseline JAR plus an optional resource-pack ZIP renders a guide without uploading files; storage failures have a usable fallback.
- Opening/editing/saving works with local files, and invalid edits clearly retain the last valid preview.

## Future features — not yet specified

These are deferred feature notes, separate from the current format contract and acceptance criteria. Record them for later specification; do not expand them into an interview or implementation yet.

- **Build origin:** allow a guide to specify the build's origin explicitly.
- **Visible origin block:** allow a block to identify the build's `0,0,0` position visually in the viewport, helping the reader orient the build.
- **Coordinate references in descriptions:** support references to individual block coordinates and ranges of blocks in description text. Render an associated button/action that highlights the referenced blocks or region in the viewport.
- **Cuboid ranges in block commands:** allow one block type to describe a full 3D area using two corner coordinates, with proposed notation `x,y,z..x,y,z` (for example, `+ stone @ 0,0,0..4,2,6`). This is future placement/removal syntax, distinct from references in description text; it is not supported by the current parser. Bound inclusivity, corner ordering, overlap/conflict validation, and removal behavior remain to be specified later.

The exact syntax, origin semantics, validation, and interaction with selected steps and active slices remain undecided.

## Out of scope

- Visual block editing, brush tools, or dragging blocks in 2D/3D.
- Accounts, collaboration, cloud storage, hosted backends, and automatic publishing.
- Minecraft simulation, timed playback, or automatically inferring updated neighbor/placement states.
- Mod-specific data/renderers, entities, inventories, command-block contents, and cross-edition conversion.
- Schematic import/export and mobile performance optimization in the first version; `.mcguide` is the initial exchange format.

## Further notes

This specification captures the approved interview decisions and implementation defaults. The shared parser/validator now validates the skill's example. The initially deferred light-theme pass is now implemented; see DESIGN.md and VERIFICATION.md for its conventions and verification limits.

No project issue tracker or triage labels were provided. Issue publication requires a separate request. Git commits and pushes require the user's explicit approval.

### Source evidence for implementation choices

- [block-model-renderer assets](https://github.com/ewanhowell5195/block-model-renderer/blob/master/docs/assets.md) and [scene construction](https://github.com/ewanhowell5195/block-model-renderer/blob/master/docs/scenes.md).
- [Three.js ViewHelper](https://threejs.org/docs/pages/ViewHelper.html), [OrbitControls](https://threejs.org/docs/pages/OrbitControls.html), and [OrthographicCamera](https://threejs.org/docs/pages/OrthographicCamera.html).
- [Standalone bevy_ecs](https://docs.rs/bevy_ecs/latest/bevy_ecs/) and [WASM data bridging](https://wasm-bindgen.github.io/wasm-bindgen/reference/arbitrary-data-with-serde.html).
- [mcmeta](https://github.com/misode/mcmeta), [26.3 block properties/defaults](https://raw.githubusercontent.com/misode/mcmeta/26.3-summary/blocks/data.json), and [26.3 registries](https://raw.githubusercontent.com/misode/mcmeta/26.3-summary/registries/data.json).
