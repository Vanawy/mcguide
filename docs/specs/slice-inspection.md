# Slice inspection UX

Status: implemented locally after approval of Q1–Q31 and final confirmation on
2026-12-09. Automated/browser checks and independent standards, specification,
and visual reviews are complete. One slider-overlap finding was corrected and
rechecked. See [verification](../../VERIFICATION.md#slice-inspection-rework--2026-12-09).
No commit, push, or deployment is authorized by implementation approval.

Scope addition: this rework introduces an Adobe-style vertical toolbar on the
left of the viewport. Selecting Slices activates its related settings bar at the
top of the viewport: Reset, Properties, and Outside opacity. Properties remains a
floating window with three dual-handle ranges, paired Min/Max inputs, and the
same Outside opacity control. Preserve the existing light design system and
keep projection, Frame build, and Highlight changes in the application header.
This request does not approve visual block editing.

## Contract at a glance

- Left toolbar: Navigation (hand icon) and Slices. Activating Slices shows six
  labeled box-shaped boundary handles and its top settings bar.
- Three independent inclusive integer ranges select whole blocks. Viewport
  handles, dual-range sliders, and manual inputs edit the same values.
- Outside context uses the selected step only, with one uniform fade that does
  not stack colors/opacity through excluded layers. Default opacity is 0%.
- Dragging updates actual textured geometry continuously, while the camera stays
  stable. Camera controls remain usable away from handle-drag gestures.
- Inspection state belongs to the current tab. Leaving Slices preserves cuts;
  Reset restores ranges but preserves opacity. Guide source is unaffected.

## Existing behavior

- Independent X/Y/Z ranges contain inclusive integer block coordinates. Equal
  endpoints select one layer; combining axes selects a box. Limits cover the
  complete guide, so changing steps does not change the slider bounds.
- A floating panel exposes axis selection, an enable checkbox, From/Through
  numbers, two sliders, and Reset all. Slice ranges survive step changes and
  currently live in shared interface preferences.
- Slices exclude whole blocks before scene creation. Neighbor culling is rebuilt
  to expose newly visible faces. Existing block models are not cut geometrically
  through their interiors. Step-change overlays and placeholders respect slices;
  step thumbnails remain unsliced.
- Each slider input requests an asynchronous scene rebuild. Cancellation rejects
  stale results, but no continuous-drag performance guarantee has been measured.
  The existing signed-axis orientation gizmo controls the camera, not slices.

## Accepted decisions

- **Q1 — Direct manipulation:** draggable viewport slice handles become the main
  way to adjust boundaries. Keep compact numeric controls for precise coordinates.
  Slice handles are separate from the camera-orientation gizmo.
- **Q2 — Outside opacity:** add one control for the opacity of blocks excluded
  by slices, from 0% to 100%, default 0%. The default preserves unobstructed
  interior inspection; surrounding context appears only when requested.
- **Q3 — Whole-block selection:** retain complete block models. Boundaries snap
  between logical block cells; selecting Y=5 retains the complete layer at Y=5,
  rather than cutting models geometrically in half.
- **Q4 — Workspace state, amended by Q5:** ranges and outside opacity belong to the current
  tab's workspace, survive refresh, and reset when another guide is opened. Other
  tabs remain independent. Inspection settings do not enter guide source or
  source-sharing links.
- **Q5 — All boundaries together:** show all six boundary handles for X/Y/Z
  together. Do not require selecting an active axis; remove the axis selector as
  redundant. Each handle identifies its own axis and boundary.
- **Q6 — Visibility:** all six handles are shown while Slices is active. The user
  confirmed this visibility condition while correcting Q5; Q9 settles what
  happens when leaving the tool.
- **Q7 — Outside context scope:** outside context comes from blocks present in
  the selected step. It does not reveal future steps or placeholders mapped to
  None. Removed-state ghosts retain their separate H-controlled, slice-clipped
  behavior.
- **Q8 — Immediate application:** dragging applies the slice immediately as the
  handle moves, rather than only when released. Coordinates, handle position,
  and the visible slice must follow the interaction. Moving only a boundary
  outline until release does not satisfy this requirement. Q27 settles the
  textured-update quality contract under load.
- **Q9 — Leaving Slices:** deactivating the Slices tool hides its handles and
  settings while retaining the applied ranges and outside opacity. Reset clears
  the cut.
- **Toolbar flow — Explicit clarification:** introduce a left vertical toolbar.
  Selecting Slices activates related tool settings at the top of the viewport,
  including a Reset button. Q11 retains a redesigned Properties window; Q14
  settles its relationship to the top settings bar.
- **Q10 — Camera remains available:** activating Slices does not disable normal
  camera controls. Q15 settles ownership of a boundary-drag gesture.
- **Q11 — Properties and dual ranges:** retain and redesign the Properties
  window. Show three dual-handle range controls, one for each axis, and two
  corresponding numeric inputs per axis. The lower endpoint/input is Min and
  the upper endpoint/input is Max; inputs permit precise manual entry of the
  same range. This supersedes the proposal to remove range sliders. The
  Properties window's relationship to the top settings bar is settled by Q14.
- **Q12 — Uniform, non-stacking context:** outside blocks retain their textures
  with the same configured outside opacity. An outside block behind another
  must not combine its color with the front block or accumulate opacity through
  additional excluded layers. This is stronger than merely making stacked
  transparent layers faint. The compositing technique remains an implementation
  decision; intrinsic glass/cutout/fluid appearance still needs verification.
- **Q13 — Toolbar appearance:** use icon controls with tooltips and a clear
  active-tool highlight.
- **Q14 — Top bar and Properties:** the top tool settings bar offers Reset and
  a Properties toggle. The floating Properties window contains the three dual
  ranges, paired numeric inputs, and Outside opacity. Duplicate Outside opacity
  in the top settings bar; both controls edit the same value and stay synchronized.
- **Q15 — Gesture ownership:** dragging a slice handle moves its boundary only;
  it does not rotate or otherwise move the camera. Camera gestures remain
  available elsewhere while Slices is active.
- **Q16 — Range limits:** endpoints stop at each other and at guide bounds.
  The smallest range is one complete block layer. Moving one endpoint never
  pushes the opposite endpoint. Apply this to viewport and Properties controls.
- **Q17 — Box-shaped handles:** use small axis-colored box-shaped handles at
  the six slice-box face centers, labeled X Min / X Max, Y Min / Y Max,
  Z Min / Z Max. Emphasize boundary outlines on hover or drag; avoid permanent
  solid plane overlays.
- **Q18 — Initial tools:** start with Navigation and Slices in the left toolbar.
  Navigation uses a hand-shaped icon and deactivates slice controls while
  preserving cuts. Keep the existing projection, Frame build, and Highlight
  changes controls in the application header.
- **Q19 — Reset preserves opacity:** Reset restores full guide ranges and
  retains the user's current Outside opacity. It does not reset opacity to 0%.
- **Q20 — Keyboard adjustment and cancellation:** focused boundary handles
  support arrows to move one block (Left/Down decrease, Right/Up increase), Shift
  for ten blocks, and Escape to cancel an active drag and restore its starting
  range. Do not intercept source-editor or numeric-input keyboard commands.
- **Q21 — Reachable handles:** keep box-shaped handles a stable size on screen
  and accessible over the structure. Offset overlapping handles with short
  guide lines to their actual boundary positions so each remains reachable.
- **Q22 — Camera stability:** changing ranges or opacity never automatically
  moves or reframes the camera; framing remains an explicit action.
- **Q23 — Explicit framing:** Frame build fits retained blocks in the selected
  step and ignores outside context. When none remain, show an empty-slice hint
  and use full current-step bounds for the explicit framing action.
- **Q24 — Context depth:** outside context respects depth relative to retained
  blocks. Context in front lightly overlays the retained build; context behind
  opaque retained blocks stays occluded, without an X-ray effect.
- **Q25 — Properties dismissal:** closing Properties only hides that window.
  Slices, its handles, and its top settings bar stay active; the Properties
  toggle reopens it.
- **Q26 — Tool persistence:** remember the active tool and Properties visibility
  per tab on refresh. Opening another guide starts in Navigation with Properties
  closed, alongside the Q4 range/opacity reset.
- **Q27 — Live textured updates under load:** keep actual textured slice
  geometry updating during a drag. Intermediate positions may be skipped to
  reach the latest position; show a small updating indicator if needed. Do not
  substitute boxes or defer all updates until release. Measure performance
  during implementation rather than promise an untested frame rate.

- **Q28 — First activation:** first activation of Slices for a newly opened guide opens Properties.
  Later tool switches respect whether the user left it open or closed.
- **Q29 — Manual input:** numeric inputs allow intermediate typing and apply on Enter or blur;
  invalid or incomplete integers show an inline error and retain the last valid
  range. Valid integers clamp to the permitted interval under Q16, with the
  final applied value visible. Escape restores the current applied value.
- **Q30 — Shortcut:** preserve Alt+1 as the shortcut for toggling Navigation/Slices, also
  during source editing, with dialog precedence unchanged.
- **Q31 — Axis-aligned dragging:** when a boundary axis points toward/away from the camera, use a
  screen-vertical drag fallback: upward increases its coordinate and downward
  decreases it. Indicate the direction and value beside the active handle.

## Visual and color correction — 2026-12-10

The user's screenshots supersede the original always-labeled handle treatment:
show a persistent bounding box with axis-colored dashed edges and transparent
gaps, without a white underlay. Draw real 3D cube grips on its six sides, linked
to the corresponding face by axis-colored stems. Keep accessible screen-sized
hit areas; show axis/coordinate labels only on hover, keyboard focus, or drag.
Retain overlap avoidance, all existing range behavior, and camera coexistence.

Implemented and reviewed on 2026-12-10. Both README screenshots and the toolbar
instructions are refreshed. See the follow-up verification record below.

Outside opacity must not change retained texture brightness merely by enabling
the compositor. Retained pixels without context in front match the direct render
at every opacity, including transparent materials. Context in front still follows
Q24. The regression uses actual renderer assets and mid-tone colors, since pure
primary-color endpoints cannot detect an extra color-space conversion.

## Selected-step bounds amendment — 2026-12-10

The production witch-farm screenshots exposed a mismatch: Frame build fits the
selected structure while the slice box spanned future blocks up to Y=126. The
user approved selected-step bounds for both the gizmo and Properties.

Unrestricted endpoints now follow the selected snapshot's bounds. A single-layer
step therefore shows one layer (for example Y=-5…-5), without future empty space.
The guide-wide coordinate interval remains the storage/validation envelope.
Explicit cuts retain absolute coordinates across step changes; an untouched
endpoint remains unrestricted when later steps expand. Returning an endpoint to
the current step's outer edge clears that side of the cut.

A saved explicit cut outside a different step stays visible/editable; expand the
control domain only enough to include that cut. Do not silently clamp away saved
cuts during navigation. Empty retained selections keep their existing hint and
framing fallback. Reset clears cuts, follows the selected step, and preserves
opacity. Camera stability and explicit framing are unchanged.

This supersedes the earlier guide-wide _display_ bounds in Existing behavior,
Q16, and Q19. No guide format or saved inspection record migration is needed.

## Implementation and verification

1. Establish one tab-local inspection state for ranges, opacity, active tool,
   Properties visibility, and first-activation behavior. Connect it to the
   existing per-tab workspace recovery; retire the shared slice preferences.
2. Implement kept/outside scene rendering and verify non-stacking context with
   ordinary blocks, glass, cutouts, fluids, special models, and placeholders.
   Preserve current guide replay, removed-state ghosts, and resource accounting.
3. Implement the toolbar, contextual bar, redesigned Properties, and six box
   handles using the existing light-theme tokens and interaction conventions.
   Synchronize every control and integrate the accepted keyboard behavior.
4. Verify actual interactions and rendered results in perspective and cardinal
   orthographic views. Measure live dragging on representative guides and report
   the results; no arbitrary guide-size/frame-rate guarantee is implied.
5. After the slice rework and final visual review are complete, refresh both
   README screenshots (`docs/images/guide-view.webp` and
   `docs/images/slices-editor.webp`) from the finished interface. Show the new
   toolbar, bounding-box handles, and outside-context opacity in the slices
   capture. Update obsolete README control instructions and image alt text
   without substantially increasing the README's length.

Rust remains responsible for guide validation, compilation/replay, placeholder
resolution, and materials logic. Browser code owns UI, camera/pointer interaction,
and renderer integration. Reuse shared Rust logic for any new heavy guide-state
processing rather than duplicating it in the UI. Keep the existing ECS/functional
architecture and small interfaces understandable to human maintainers.

Acceptance scenarios:

- Negative coordinates, one-layer selections, guide-bound limits, crossed
  endpoint attempts, numeric intermediate/invalid input, and Escape cancellation
  produce consistent ranges across handles, sliders, and inputs.
- All six handles remain reachable in perspective and orthographic views,
  including overlap, camera-facing axes, and keyboard navigation. Camera gestures
  do not compete with boundary dragging. Framing handles empty retained regions.
- Outside opacity at 0%, intermediate values, and 100% respects depth and does
  not stack excluded-layer colors. No future-step blocks or None choices leak
  into context; change overlays remain slice-clipped and H-controlled.
- Reset retains opacity; switching tools retains cuts; Properties closes
  independently. First activation, Alt+1 during editing, modal precedence,
  refresh, two independent tabs, and opening another guide follow Q4/Q25–Q30.
- Live dragging and latest-position completion preserve textures, expose newly
  visible faces, and avoid camera jumps. Existing source editing, instruction
  references, thumbnails, and guide export/share behavior remain intact.

No product decisions remain open in this interview. Representative rendering
and interaction checks are recorded in [VERIFICATION.md](../../VERIFICATION.md);
performance still varies with guide size, models, browser, and GPU. If a renderer
limitation prevents the accepted visual contract, report it before proposing a
reduced behavior; do not silently substitute stacking transparency or an
outline-only drag preview.

The next requested feature is [non-block guide items](guide-items.md). Record its
needs separately; it is not part of this slice implementation.

## Facts to preserve during design

Simply clipping a previously culled full scene cannot reveal faces already
removed by culling. The renderer's optimized scenes and special materials need
careful treatment; applying opacity consistently across ordinary blocks, glass,
cutouts, fluids, special models, and placeholders needs dedicated depth and
color checks; the completed checks and their limits are recorded in VERIFICATION.md.

These are implementation constraints, not reasons to ask the user to choose a
graphics technique. The interaction and visual contract must be settled first.

Related: [current viewport contract](../../SPEC.md#viewport-and-slices),
[placeholder visibility](placeholders.md),
[coordinate-reference behavior](coordinate-references.md),
[domain terms](../../GLOSSARY.md), and [design system](../../DESIGN.md).
