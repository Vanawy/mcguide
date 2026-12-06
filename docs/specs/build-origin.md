# Fixed-origin marker — interview draft

Status: approved by the user at Q41 on 2026-12-06, including Find origin behavior. Implemented in v2; see [VERIFICATION.md](../../VERIFICATION.md) for automated coverage and remaining browser checks. Configurable origin and coordinate rebasing are dropped; `(0,0,0)` remains fixed, with existing negative-coordinate support.

## Requested outcome

The original request combined a configurable origin with a visual indication of `0,0,0`. The user determined that the existing fixed origin and negative coordinates already cover coordinate placement. The remaining candidate is an optional visual marker of the existing zero position.

## Settled scope

- Keep authored coordinates literal and unchanged throughout validation, replay, slices, diagnostics, and descriptions.
- Keep `(0,0,0)` as the origin; do not add origin metadata, a chosen replacement origin, or rebasing.
- Real Minecraft world-placement offsets remain outside this feature.
- **Q36:** retain a toggleable visual marker at the existing `(0,0,0)` as a viewer-only helper. It does not contribute blocks, materials, step operations, or expansion-budget usage, and needs no guide metadata or migration.

## Marker contract

- **Q37 — Appearance:** use a thin blue wireframe outlining the zero-coordinate block cell and a small `0,0,0` label. The interior stays transparent. Keep it visually distinct from green additions and red removals.
- **Q38 — Visibility:** when enabled, the marker remains available across all steps, including an empty or occupied zero cell, and is visible through build geometry. Dim the outline when zero is outside the active slices while keeping its label readable. It does not represent a block included in those slices.
- **Q39 — Controls:** put an Origin marker checkbox in View, default it off for a new reader, remember the reader's preference locally, and expose an O shortcut outside text entry. Keep the existing guards for dialogs and menus and show the shortcut in the menu. The setting is never written into guide or shared-source text.
- **Q40 — Framing:** toggling visibility alone leaves the camera unchanged. Frame build uses build geometry and excludes the marker. Thumbnails also exclude it. Provide a separate Find origin action.

The helper does not change grid placement, slice limits, block bounds, replay, diagnostics, or source coordinates. Marker geometry needs no Minecraft assets. Its label must not intercept normal viewport navigation.

### Find origin

Find origin turns the marker on and frames its cell at a useful zoom, centered on `(0,0,0)`. Keep the camera's viewing direction and projection, active slices, selected step, and source unchanged. Store the enabled visibility through the same local preference as the toggle. This explicit navigation action can move the camera; merely showing/hiding the marker cannot.

The action remains usable with an empty build or without game assets. A loading/empty-state notice must not obscure the origin after an explicit Find origin action. Existing Frame build returns to framing build geometry without treating the marker as part of the build.

## Acceptance examples

1. Enable the marker in a new guide: only a transparent blue cell outline and readable coordinate label appear; toggling does not move the camera or change any source/counts.
2. Add, replace, and remove a real block at zero across steps: its normal changes remain correct and the helper stays independent.
3. Exclude zero using any slice axis: the outline dims, the label remains readable, and slice limits/visible build blocks do not change.
4. Put all build geometry far from zero: Frame build fits that geometry, thumbnails omit the marker, and Find origin can locate zero separately.
5. Use Find origin while the toggle is off, the build is empty, or assets are unavailable: the marker becomes visible and the camera locates it without changing projection, viewing direction, slices, or step.
6. O follows the established shortcut guards; the View checkbox and local visibility preference stay synchronized. Guide save/copy/share text contains no marker state.

## Source findings before v2 implementation

Historical interview evidence below describes the baseline before these changes. Current delivery and verification are tracked in the roadmap and VERIFICATION.md.

- Commands, compiled block positions, replay, diagnostics, material-coordinate lists, and slices currently use the same authored signed-integer coordinates. There is no origin field, rebasing, world offset, or rotation transform.
- The documented directions are positive X east, positive Y up, and positive Z south. Empty cells are air.
- The current renderer centers full block cells on their integer positions; a full cube at zero spans approximately `-0.5..0.5` in viewer units. A block-cell marker and a mathematical corner marker therefore represent different locations.
- Main-view helpers are separate from the build-content group. A viewer-only marker can stay outside block entities, step operations, materials, and snapshots. This technical possibility does not decide the requested marker's role.
- Thumbnails use a separate scene containing cumulative build blocks only; they currently exclude the main-view grid, gizmo, slices, and change overlays.

Sources: [position/domain types](../../crates/mcguide-core/src/model.rs), [format directions](../../.agents/skills/mcguide/references/format.md), [ECS replay and snapshots](../../crates/mcguide-engine/src/lib.rs), [viewer and thumbnails](../../web/src/viewport.ts), and the locally inspected pinned block-model-renderer dependency.

## Confirmation

The user confirmed the complete marker contract at Q41 on 2026-12-06. No feature code has been implemented.

The earlier Q35 about combining unshipped file-format features was resolved by Q42: use the planned version-2 release and one version-1-to-2 migration. This viewer-only marker still needs no format change.
