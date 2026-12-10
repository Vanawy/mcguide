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

The authoritative, portable syntax reference is [the mcguide format reference](.agents/skills/mcguide/references/format.md). The [example guide](.agents/skills/mcguide/assets/example.mcguide) demonstrates format 2, ranges, coordinate/material references, replacement, and an instruction-only step. The [bridge example](examples/bridge.mcguide) adds multiple reader-configurable materials and temporary resources.

The agreed essentials are:

- Explicit, non-nested `begin` and `end` markers delimit each step. Step numbering is derived from source order.
- `title:` and `description:` are optional. Titles precede descriptions. After `description:`, ordinary lines are description text; change lines and whole-line `#` comments are excluded. There is no `|` marker.
- `+ block[properties] @ x,y,z; x,y,z` adds blocks, and `- block[properties] @ ...` removes them. Short IDs imply the `minecraft` namespace.
- Additions fill unspecified properties with version-specific defaults. Ordinary removals need only a block ID and position; optional explicit properties act as guards. The engine captures the actual removed state for replay/ghosts. Removing and adding at the same coordinate expresses replacement.
- Text references such as `[redstone]` display a readable name followed by an icon. References resolve items first and blocks second; block commands require actual block IDs. Unknown references are warnings; unknown command blocks are errors.

## Viewer and editor behavior

### Viewport and slices

The viewport provides orbit, pan, zoom, frame-build, a Perspective/Orthographic
switch, and a clickable signed-axis orientation gizmo without an opaque
backplate. Projection, frame-build, and Highlight changes remain in the application
header. Clicking a cardinal direction snaps to its orthographic view; subsequent
orbiting remains available. Camera controls operate on viewing only.

A left vertical toolbar offers Navigation (hand icon) and Slices. Activating
Slices shows its contextual top settings bar, an axis-colored dashed bounding
box with transparent gaps, and six 3D cube grips. Axis/value labels appear on
hover, focus, or drag. Properties exposes all three dual-handle ranges
with paired Min/Max inputs. Outside opacity is synchronized between Properties
and the top bar. Alt+1 toggles the tool, Alt+2 toggles Instructions, and Alt+3
toggles Source, including during source editing; modal dialogs take precedence.
Checked View-menu entries reflect these states.

Ranges use inclusive integer block coordinates, with equal endpoints retaining
one complete layer. Endpoints stop at each other and the displayed step bounds. Dragging
updates actual textured geometry and newly exposed faces before release; camera
motion is independent and never automatic. Outside context uses the selected
step only and fades once, without accumulating colors through excluded layers.
Leaving Slices preserves cuts; Reset restores full ranges but preserves opacity.
Ranges, opacity, active tool, and Properties visibility recover independently in
each tab and reset on opening another guide. Guide source, exported text,
materials, and thumbnails remain unaffected. The complete keyboard, input,
framing, and visibility contract is in the
[slice inspection specification](docs/specs/slice-inspection.md).

Slice bounds follow the selected step when unrestricted. Explicit cut coordinates
persist across step changes; an untouched endpoint remains unrestricted as later
steps expand. Numbers, sliders, and the gizmo use the same displayed interval.
Saved cuts outside the current step stay editable and may produce an empty slice.
See the [selected-step bounds amendment](docs/specs/slice-inspection.md#selected-step-bounds-amendment--2026-12-10).

Additions use a green overlay; removals use distinguishable red ghosts from the previous snapshot, including the removed block's previous state. Replacements show both without an unreadable coplanar artifact. Overlays respect the active slices. Operation signs, material names, and quantities remain in the instruction log; the viewport omits the redundant Added/Removed legend. A toggle hides change overlays, with a visible `H` key hint. The shortcut operates outside text fields, source editing, menus, and dialogs.

### Step navigation and log

Selecting a step updates the main preview, source context, instructions, and change log. Previous/next controls, a single step count, a hollow progress ring, and Collapse share the instructions header, replacing the separate navigation footer. Navigation remains available when the instruction body is collapsed and does not interfere with text editing shortcuts. The step rail begins with the guide title and a compact row containing the step count and total changes; the target Java version appears beside the filename. Each step has a lazily generated, cached cumulative thumbnail. Proposed default: thumbnails use a consistent overview camera; the selected viewport keeps its own camera and slicing controls.

The build log is a collapsible instruction panel docked below the viewport at all window sizes, so it does not cover the build. It shows the selected step's rendered title/description and groups additions/removals by material with icons, quantities, and expandable coordinates. Instruction-only steps have unchanged geometry and an empty change list. Missing titles fall back to `Step N`, using one-based user-facing numbering.

### Source editor

The editor folds complete step bodies and shows useful step labels when folded. It provides syntax highlighting, line/column diagnostics, and autocomplete with icons in title/description references and block positions in change commands. Property autocomplete supplies valid keys and values for the chosen block. The same IDs, labels, and icon cache back both editor suggestions and rendered text. Existing editor undo/redo and unsaved-change protection remain available.

Changes trigger debounced validation of the complete guide. A new valid document replaces the active guide atomically. An invalid edit keeps the previous valid document/preview and visibly marks it as outdated. On an initially invalid file, show diagnostics without manufacturing a partial valid preview. Reference warnings do not prevent display. Format versions or game versions outside the implemented contract produce explicit diagnostics.

### Local files and assets

Group File, Editor, View, and Assets menus beside the current filename. File provides Open, Save, and Save As; View contains pane visibility toggles; Assets provides Update assets. Use browser local-file APIs for Open, Save, and Save As where supported. Provide file-input and download fallbacks where in-place saving is unavailable. The UI distinguishes a saved file from a downloaded copy, and protects unsaved source when replacing a guide.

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

## Approved v2 features

All seven contracts, the Q128 stale-source navigation guard, and the instruction-row refinement are approved and implemented locally. The sections below retain their acceptance contracts; [IMPLEMENTATION.md](IMPLEMENTATION.md) records delivery and [VERIFICATION.md](VERIFICATION.md) distinguishes automated checks from remaining rendered/browser review. Fixed `(0,0,0)` remains the origin; configurable origin is dropped.

- **Fixed-origin marker — implemented in v2:** retain an optional viewer-only helper at the existing `(0,0,0)`, with no new origin metadata, coordinate transformation, or material/step counts. See [the approved contract](docs/specs/build-origin.md).
- **Coordinate references — implemented in v2:** use bare `@x,y,z` and `@x,y,z..x,y,z` in step descriptions, with amber viewport outlines and an explicit Frame reference action. Share the planned format-2 release; migration preserves literal version-1 prose through targeted escapes, with the subsequent Q77 LF amendment. The complete contract, including disabled reference actions during stale/pending validation, was approved at Q62. See [the specification](docs/specs/coordinate-references.md).
- **Cuboid ranges — implemented in v2:** introduce `mcguide 2` with inclusive `x,y,z..x,y,z` ranges, independent of corner order. Identical corners cover one block with a warning. Both operations can mix points and ranges. Compatible same-ID overlaps coalesce with a warning; different IDs or conflicting properties are errors. Valid older files migrate in memory on open with a notification and require manual saving. Invalid older files stay unchanged and show a migration-needed warning. Include CLI migration in the AI authoring skill. See [the approved contract](docs/specs/cuboid-ranges.md); format 2 implements the extension with shared version-1 migration.
- **Reader-configurable placeholder blocks — implemented in v2:** use property-free format-2 `placeholder:<name>` IDs discovered from commands. Preserve logical occupancy/identity even when mapped to None; readers choose a full non-air Java 26.3 block state per ID. Store choices in the current workspace/draft, excluding them from files/share links. Add a docked View → Placeholders pane with Alt+4, live updates, and mapped references. Instruction rows use `Roof → Stone [icon] ×12` or `Roof → None ×12`. The user approved [the complete contract](docs/specs/placeholders.md) at Q110.
- **Build-wide resources summary — implemented in v2, priority 6:** show block-cell counts grouped by resolved block ID, combining properties/orientations. Include temporary defaults on and uses per-type peak counts assuming removed blocks are reusable; off uses final-build counts regardless of selected step/slices. Apply reader mappings live, omit None, and label relevant unassigned entries/incomplete or stale counts. Add the Resources button/View dialog with search, sorting, nearby quantities/icons, and Copy list. The user approved [the complete contract](docs/specs/resources-summary.md) at Q120. The approved [materials-exclusion extension](docs/specs/exclude-materials.md) adds step-local `exclude-materials: true`, chronological reusable supply and additional requirements, final-build supply credits, and unresolved-supply notes; guides without the field retain the original counts.
- **Step-number badges and Editor menu — implemented in v2, priority 7:** show `#step1`, `#step2`, etc. as bordered/background inline badges immediately after exact `begin` lines in current source, including invalid drafts, without inserting source characters. Keep badges visible through folding and out of copied/exported/shared text. Enable by default with a remembered checked Editor → Step numbers item. New Editor also exposes existing Undo/Redo, Find/Replace, Go to line, and moved Fold-all/Unfold-all commands with proper editor/control focus. Q121–Q128 approve [the complete contract](docs/specs/step-number-hints.md), including the guard against scrolling to stale preview source spans.
- **Instruction-row design — implemented in v2:** keep quantity immediately beside the block name/icon, with the icon after text, for ordinary and placeholder material/change rows. Retain the uniform `Roof → Stone [icon] ×12` / `Roof → None ×12` format. This includes the earlier requested polish; see [the design contract](docs/specs/instruction-rows.md).

All listed v2 features have approved syntax, validation, and viewer behavior.

### Share a guide through a URL — implemented in v2

Provide a **Copy share link** action that embeds the current `.mcguide` source in a URL. Recipients can open a snapshot of the guide without downloading a file or using an application backend. This is recorded for future implementation; it does not change the current file workflow or format contract.

**Encoding:** `.mcguide` source → UTF-8 → gzip; prepend ASCII `MCG` plus one unsigned byte containing the actual document major version, then encode the complete envelope as Base64url without padding. Q71 confirms this header: format 2 begins with hexadecimal `4D 43 47 02`. Include the four-byte prefix in the final URL budget. Validate that the decoded source header matches the binary major before migration/import; outer `v1` independently versions the sharing codec.

```text
https://<app-address>/#guide=v1.<payload>
```

Preserve the complete current source, including titles, descriptions, comments, whitespace, and formatting. Q77 explicitly normalizes CRLF to LF at viewer ingress and in CLI migration output; notify and mark changed viewer copies unsaved without automatically writing a file. Preserve BOM, final-newline presence, and all non-line-ending characters. The codec itself round-trips its input exactly. `v1` identifies the sharing codec independently of the `.mcguide` format version. Coordinate ranges are a possible source-size optimization, **not a prerequisite** for this codec.

**User flow:**

1. Validate the current source before creating a link. If invalid, show the existing diagnostics instead of generating a link.
2. Generate the link, always display its complete selectable text with a Copy button, and attempt automatic copying where permitted by browser and URL-length policy. Show a success state only after copying succeeds; manual copying remains available.
3. On opening a shared link, decode and validate it before loading it. Protect unsaved local work; validation and a declined replacement must not overwrite that work.
4. Show clear errors for malformed payloads, unsupported sharing-codec versions, and invalid guide content.

Q63–Q70 settle import and naming behavior: after disclosure and draft recovery, valid embedded guides load automatically into clean workspaces; unsaved work gets replacement/cancel, source inspection, and Download current guide. Imported snapshots detach the previous file handle and are unsaved. Their default filename is `unnamed.mcguide`; optional unique nonempty top-level format-2 metadata `name: ex` supplies `ex.mcguide`, independently of `title:`. It supplies new-file/Save As/download suggestions without renaming ordinary Save targets. Filename suggestions are sanitized with warnings while preserving authored metadata; Q91 caps the suggestion at 200 UTF-8 bytes, including extension. The complete contract documents reserved names and exact cases. Remove the sharing fragment after successful import; retain it after failure/cancellation. Outgoing app addresses preserve the current origin/path and replace the query/fragment, with a warning for local addresses.

Q74 uses current-source name metadata for filename suggestions even when unrelated build errors exist, with the established filename fallback when metadata is missing/invalid. Q75/Q77 require LF consistently, including viewer input and CLI migration output, with notices and unsaved state for changed viewer copies. Q76 chooses native browser gzip support with feature detection and a local-file alternative when unavailable. Q78 requires cancellable background preparation/decoding/validation with the active workspace usable and no automatic timeout or loading byte cap. Q79 keeps invalid decoded source in read-only inspection with diagnostics and a download action rather than replacing the main editor.

**Size policy:**

- Target **8,000 characters maximum for the complete final URL**, counting the app address, prefix, and encoded payload.
- This allows approximately 6 KB of compressed data before subtracting URL overhead. Original source capacity depends on compression; do not promise a fixed uncompressed guide size.
- Above the budget, explain that sharing compatibility may vary. Offer **Download .mcguide** as the recommended alternative and **Copy long link anyway** as an explicit choice.
- The budget is a product recommendation, not a universal compatibility guarantee. Browsers, messaging apps, and link-handling tools have different limits.
- Per Q72, embedded-link loading has no app-imposed URL-length, compressed-byte, or decompressed-source-byte cap: attempt decoding and normal validation for a link supplied by the browser. Link creation uses the complete final URL length for its warning/explicit long-link choice, without additional byte caps. Existing construction-operation budgets and approval still apply.

**Limitations and integration:**

- Include guide text only. Minecraft assets and resource packs are excluded; recipients load their own.
- Decode the fragment locally. The fragment is not included in the HTTP request, but anyone possessing the link can read the guide; Base64url provides no encryption.
- Links are snapshots. Later edits do not update previously shared links.
- The app address must be accessible to recipients. A localhost link is not publicly shareable.
- Keep shared-link handling compatible with the existing AI usage disclosure window, saved drafts, and local-file workflow.

Supporting browser/API research and implementation seams are recorded in [URL-sharing research](docs/research/url-sharing.md). The user approved [the complete sharing contract](docs/specs/url-sharing.md) at Q92.

### Load a guide from an external URL — implemented in v2

Allow an app link to contain the URL of an external `.mcguide` or plain-text file, which the viewer fetches and loads. This is a second sharing mode, separate from embedding compressed source. The external URL refers to content that may change later; embedded source links remain snapshots.

The intended workflow remains browser-only, with guide validation, unsaved-work protection, migration notifications, and disclosure handling shared with other imports. Minecraft assets remain local. Treat the nested URL and fetched content as untrusted input and interpret the response only as guide text.

Q80–Q84 specify `#url=<percent-encoded absolute URL>`, rejecting duplicate/conflicting embedded/external inputs. After disclosure/recovery, show the target and require explicit Load before contacting it. Allow arbitrary HTTPS hosts under browser CORS rules, omit Fetch credentials/authorization/referrer, reject URL userinfo, and use no application proxy. Initially reject redirects and obvious loopback/private/link-local literals or local hostnames after URL canonicalization; this is not a guarantee about arbitrary DNS resolution.

Q85–Q89 add cancellable remote downloads without fixed byte caps or automatic timeouts; strict UTF-8 guide text regardless of filename/MIME; the shared import/LF/name/unsaved-work rules using the exact staged response without a second fetch; locator removal only after success; File → Open URL… with Load and Copy URL link; and deferred expected-content-hash pinning. Q90 also rejects unspecified, carrier-shared, and deprecated IPv6 site-local literals, including mapped IPv4 classification. Regular Copy share link remains an embedded snapshot. Concrete filename/destination cases and acceptance scenarios are approved at Q92 in [the sharing contract](docs/specs/url-sharing.md). Findings and limitations are recorded in [remote guide loading research](docs/research/remote-guide-loading.md); implementation is included in v2.

### Explicit guide items and mob markers — implemented locally; visual review pending

Guides support separate `+ item <id> [* N] @ ...` and removal commands. Item
quantities coexist at coordinates with blocks and other items, replay
transactionally, and contribute separate item-unit Resources pools. Repeated
item coordinate occurrences sum quantities; their raw units count toward the
existing operation budget. Static 3D models, quantity/diff badges, slice/reference
integration, editor support, and asset fallbacks follow the approved
[guide-items contract](docs/specs/guide-items.md). The initial item layout remains
subject to the user's rendered visual review. The approved mob extension adds
`+ mob <id> [* N] @ ...` with the same marker rules and separate mob resource
units. `[mob:villager]` references a mob explicitly; bare item references retain
their meaning. Villager/native heads and named fallback markers are static.
No consumption or inventory
simulation or automatic block/item cost conversion is introduced.

## Planned features under specification

- **Slice inspection rework:** draggable boundaries, outside-context opacity,
  and an Adobe-style viewport toolbar. Approved through Q31 and implemented
  locally with automated/browser checks and independent review complete. See the
  [slice UX contract](docs/specs/slice-inspection.md).


## Deferred features

- **Native CLI structure rendering:** export an image of the Minecraft structure
  using Rust without browser or JavaScript runtime dependencies. Reuse shared
  guide logic; exclude web-interface screenshots. The render command, model
  coverage, graphics backend, and priority need a later specification. See the
  [deferred feature note](docs/specs/native-cli-rendering.md).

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
