---
version: 1
slug: "web-src-viewport-ts"
primary_target: "web/src/viewport.ts"
related_targets: ["web/src/slice-controls.ts","web/src/slice-handles.ts","web/src/styles.css"]
---

# Slice inspection

Mode: Operate. Extend the existing local build workbench using the established
light palette, typography, flat docks, and lifted floating controls. The approved
interaction contract is docs/specs/slice-inspection.md, Q1–Q31.

## Direction contract

THESIS: Inspect the inside of a Minecraft structure through direct boundary
manipulation, with precise controls always available beside the scene.

OWN-WORLD: White controls over the blue-gray canvas; restrained green selection;
red/green/blue axes; existing 7px control corners and quiet UI sans typography.

STORY: Choose Slices in the left tool strip, inspect the dashed axis-colored
bounding box, and drag 3D cube grips on its six sides. Axis/value labels appear
only on hover, focus, or drag. Adjust precise ranges in Properties. Fade surrounding context
once without accumulating excluded-layer colors. Navigation retains the cut.

FIRST VIEWPORT: A 44px tool strip sits inside the viewport's left edge. Slices
reveals a compact options bar across its top and a floating Properties window
below it. Existing projection and framing remain in the application header.

FORM: seed: none (pinned). The user specified "left vertical toolbar", settings
"on top of viewport", a Properties window, and "boxlike handles". No comp or
new visual world is needed for this extension.

Visual correction: the user's screenshots reject the floating white labeled
buttons. Their new request pins a bounding box with axis-style, optionally
striped lines and cube gizmos on its sides. Use actual viewport geometry;
transparent DOM targets retain accessible pointer/keyboard interaction.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

Preserve DESIGN.md and its tokens. Verify actual browser controls, keyboard and
depth composition, plus desktop captures. No generated or replacement imagery.

Selected-step refinement: unrestricted box/Properties endpoints follow the
selected snapshot. Explicit cut coordinates survive navigation and remain
editable outside a different step. The production witch-farm screenshots in the
December 10 follow-up are the regression reference for future Y=126 space.
