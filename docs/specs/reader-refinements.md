# Reader refinements

Approved through the user's requests and three clarification answers on
2026-12-06. These are reader/editor changes, not a document-format migration.

## Connection inference and material rows

Omitted redstone-wire north/east/south/west connections are inferred using Java
26.3 static game rules. Power remains authored/default 0. Explicit directional
properties override the projection. Infer after placeholder choices and before
slices, including affected existing wires. Removed ghosts use pre-step neighbors.
Keep omitted-direction intent in logical history for reversible replay; resolve
automatic values when checking explicit removal guards. No tick/circuit-power or
animated block-entity simulation is implied. See the [rule research](../research/redstone-connections.md).

Group instructions by operation and logical material ID across all blockstate
variants. Show one aggregate count; retain every variant's properties and
coordinates in expanded details. Distinct placeholder IDs keep their authored
roles even when a reader selects the same replacement material.

Rust owns material aggregation and reader projection. Browser workers request a
step with current reader choices; Rust resolves substitutions, then static
connections, and returns render blocks/overlays plus authored material groups.
Each group carries its operation, logical ID, count, and state/coordinate variants
with automatic-connection metadata. TypeScript renders these results; it does not
regroup materials or interpret wire defaults. Resource totals and scene projection
share the Rust reader-choice resolver. Native logical snapshots remain available.

## Steps without changes

Combine instruction-only steps by default, with a checked View preference that
restores individual steps when off. Leading/intermediate instruction-only steps
join the next changing step. Trailing instructions join the last changing step.
An all-instruction guide becomes one group; an empty guide remains empty.

Keep original step numbers/ranges on previews and navigation. Show the changing
step's title/preview, retain all titles and instruction paragraphs in order, and
highlight only that group's construction diff. Navigation visits groups; source,
inferred editor badges, logical replay, and guide text remain unchanged. Preserve
the underlying position when toggling, including direct saved-step restoration.
Persist that source position separately from the group's displayed construction
step. Reject late selection/projection results after newer navigation, guide, or
reader-choice changes. Display-group calculation remains reader presentation;
logical replay and all material/state rules stay in Rust.

## Selection, disclosure, and import review

Editor current-line styling must leave selected text visible; occurrence matches
use a quieter tint than the selected range.

AI:X opens a short anchored nonmodal tip, offered on first visit in place of the
automatic disclosure modal. Hover/focus and clicking the icon can reveal it;
Escape/outside click/dismiss can close it. Full disclosure remains accessible
through the tip and About → AI usage, and an explicit disclosure hash still works.
About also links to the existing GitHub repository and vanawy.dev; repository
visibility is controlled separately. Mobile toast/rework is outside this pass.

Shared-guide review names the decision: Open shared guide? Separate the incoming
guide's title/step count from the unsaved-current-guide warning. Put Download your
current guide in that warning; label the incoming download separately. Keep source
inspection, Cancel, and Open guide, with no source replacement before acceptance.
