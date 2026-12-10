# Non-block guide items

Status: item and mob support are implemented and rendered behavior is approved.
Q1–Q17 are accepted, including Q11 after the camera-facing correction. The user
said “ok good to push deploy” on 2026-12-10, authorizing publication of this work,
and requested that the MCGuide authoring skill be updated accordingly.


## Requested behavior

- Guides can specify non-block Minecraft items and display them in the 3D view.
- Multiple guide items may share the same coordinates.
- Guide items may also share coordinates with a placed block. Block occupancy
  must not cause these item entries to conflict or replace the block.
- Guide items contribute to the Resources calculation, rather than being purely
  visual annotations.

Example: a structure has several water-source blocks, with water-bucket items
attached to two source coordinates. Both buckets are visible alongside the water
blocks and are included in resource requirements. Sharing coordinates must not
collapse distinct item entries into one.

## Decision status

Q1–Q14 settle the item specification, including domain behavior, format, replay,
accounting, count units, asset fallback, and view-tool behavior. There are no
unanswered item or mob specification questions. Q16–Q17 settle the mob extension
recorded below. Q11's rendered layout was accepted after the camera-facing
correction, and publication is authorized as recorded at the end. No entity or
inventory simulation or automatic consumption is implied.

The initial slice-work isolation was superseded by the user's later request to
include the updated main working tree. A frozen read-only snapshot is now
integrated here; the original checkout is preserved.

Related: [resource accounting](exclude-materials.md), [main specification](../../SPEC.md),
and [domain terms](../../GLOSSARY.md).

## Accepted decisions — round 1

The user answered yes to Q1, Q2, Q3, and Q4 on 2026-12-10. These decisions are
accepted. Final shared-understanding confirmation is recorded below.

- **Q1 — Item scope:** accept any item ID from the pinned Java registry,
  including inventory items that also have a block form (for example, stone).
  An explicit item operation distinguishes these from placed blocks. Initially
  accept plain IDs only: no item components/NBT, custom item variants, or
  reader-configurable item placeholders.
- **Q2 — Identity and quantity:** model identical guide items at the same
  coordinate as a quantity of the same item, with no author-assigned instance
  names. Two authored bucket units at one coordinate remain two units in state
  and Resources; grouping them must never discard quantity. Different item IDs
  at that coordinate remain distinct.
- **Q3 — Lifetime:** items persist in cumulative previews until explicitly
  removed by an item operation. Adding/removing a block at their coordinate
  never adds/removes the items. An item removal removes only the requested
  quantity, and removing more than exists is a validation error. No automatic
  bucket emptying, consumption, attachment, or inventory simulation.
- **Q4 — Format compatibility:** add an optional format-2 extension, retaining
  existing block syntax and behavior. Existing format-2 files need no migration;
  format 1 retains its old rules and must migrate before using item operations.
  Older viewers may reject new item commands.

## Design tree

1. Item scope (Q1) → ID validation/completion, asset coverage and fallbacks.
2. Identity/quantity (Q2) + format compatibility (Q4) → exact syntax,
   repeated-coordinate/range behavior, checked quantity and operation budget.
3. Lifetime (Q3) + identity (Q2) → transactional additions/removals,
   Resources reuse/final-only/exclusion semantics and item/block resource units.
4. Identity (Q2) + lifetime (Q3) → co-location layout, quantities in 3D,
   additions/removal ghosts, coordinate-reference and slice interactions.
5. Settled contracts → acceptance scenarios and final shared-understanding
   confirmation; only then implementation may begin.

## Repository facts

- The current format uses explicit block additions/removals and cumulative,
  transactional replay. Matching block-operation overlaps currently coalesce;
  that rule cannot silently discard authored item quantities.
- Resources currently count block cells and reusable stock, without automatic
  block-to-inventory, bucket, consumption, or recovery conversions.
- The pinned registry already includes item IDs as well as block IDs; existing
  material references resolve item IDs first. Command syntax currently requires
  blocks. See the [format reference](../../.agents/skills/mcguide/references/format.md).
- Rust owns validation, domain state, replay, and accounting; TypeScript owns
  browser presentation and rendering. See [architecture](../architecture.md).


## Accepted decisions — round 2

The user accepted Q6–Q8 and subsequently answered yes to the Q5 syntax proposal
on 2026-12-10. All four decisions in this round are accepted. Final confirmation is recorded below; Q11 retains its rendered-review gate.

- **Q5 — Item command syntax — accepted:** use `+ item water_bucket @ 0,0,0` and
  `- item water_bucket @ 0,0,0`, with optional `* N` before `@` for a positive
  integer quantity, for example `+ item water_bucket * 2 @ 0,0,0`. Omission means
  one unit. Short IDs imply `minecraft`; block commands remain unchanged. Exact
  range/repetition and quantity-limit rules follow after this syntax is settled.
- **Q6 — Transactional item replay — accepted:** validate item removals against the
  pre-step item counts and apply all removals before additions regardless of
  textual order. A removal plus addition of the same item at one coordinate is
  valid if the pre-step quantity covers the removal. An addition cannot rescue
  an excessive removal in that same step. A failure anywhere in either block or
  item operations rejects the whole candidate guide, preserving the last valid
  preview; backward replay restores exact quantities.
- **Q7 — Resource policy and units — accepted:** extend the existing chronological stock
  policy to explicit item units: removed units can supply later additions of the
  same item ID; materials-excluded additions supply only shortfalls when reached;
  whole-guide and final-only modes retain the established stock/supply formulas.
  Keep item-unit resource keys distinct from block-cell resource keys even when
  IDs match. Thus explicit stone items do not supply stone block placements, and
  water cells are not converted into buckets or removed from block counts.
  Resource rows and copied lists identify the unit/kind, avoiding ambiguous
  combined totals. No item/block or filled/empty-bucket conversion is inferred.
- **Q8 — 3D presentation — accepted:** use static Minecraft item-model geometry from the
  user's loaded assets, rather than screen-facing icon billboards or simulated
  dropped entities. Display compact, deterministic groups near their anchor
  cells so different item types remain distinguishable alongside a co-located
  block. Render one model per item type at a coordinate and show an explicit
  quantity badge for quantities greater than one. Exact offset/occlusion,
  fallback, slicing, and highlight contracts follow after this visual approach
  is settled; browser inspection must verify readability during implementation.

### Acceptance examples for Q7

Item quantities are independent of block counts. These examples follow the
accepted stock policy; they do not claim Minecraft inventory simulation.

| Item history | Include temporary on | Include temporary off |
| --- | --- | --- |
| Add 2 water buckets; remove them; add 2 elsewhere | Water bucket 2 items | Water bucket 2 items |
| Add 2 water buckets; remove both; retain the water blocks | Water bucket 2 items | No water bucket requirement |
| Add 2 excluded water buckets; remove them; add 2 normally | No additional water buckets | No additional water buckets |
| Add 2 normal water buckets; remove them; add 2 in a later excluded step | Water bucket 2 items | Water bucket 2 items: existing stock was reused |
| Keep 2 stone item units and 3 stone block cells | Stone 2 items; stone 3 block cells | Stone 2 items; stone 3 block cells |

### Rendering evidence

Read-only inspection of the locally cached, pinned block-model-renderer 3.3.0
package found a lower-level item pipeline returning Three.js groups, including
extruded generated-item geometry. The existing app's `renderItem` path produces
DOM icons. `createScene` remains block-specific even for overlay entries; item
models therefore need a deliberate browser rendering integration. Real visual
readability and complete Java 26.3 item coverage remain unverified. Relevant app
seams: `web/src/assets.ts`, `web/src/viewport.ts`, and `web/src/types.ts`.


## Accepted decisions — round 3

The user accepted Q9, Q10, Q12, and Q13 on 2026-12-10. Q11 was accepted
"for now" with the explicit condition that the user needs to see the rendered
result to decide finally. Implement Q11 as the initial direction after final
specification confirmation; retain visual review as an open acceptance gate.

- **Q9 — Points, ranges, and repeated occurrences:** item commands accept the
  existing semicolon-separated points and inclusive cuboid ranges, including
  negative coordinates and unordered range corners. `* N` applies at every
  coordinate occurrence. All occurrences add quantities, including repeated
  points, overlapping ranges, and repeated command lines. Removals likewise
  sum before the pre-step availability check. Unlike block coalescing, repeated
  item occurrences do not discard units or emit duplicate-operation warnings;
  the existing degenerate-range warning still applies.
- **Q10 — Quantity and operation limits:** quantities are positive decimal whole
  numbers, with no Minecraft inventory stack limit. Reject zero, negative,
  fractional, malformed, out-of-range, or overflowing quantities/counts with
  source diagnostics. Use checked integer arithmetic. Charge N times the raw
  region volume for both item additions and removals, including repetitions,
  against the same whole-guide budget as block visits. The default stays
  100,000; retain the existing explicit approval flow for higher budgets and
  preflight before coordinate expansion. Store quantities/counts within the
  existing checked u64 domain range; browser budgets retain their existing safe
  integer ceiling, keeping resulting browser quantities exact.
- **Q11 — Co-location readability — provisional pending rendered review:** render small, upright, static item models
  in a compact grid above the anchor cell, with fixed world orientation and
  stable slots ordered by item ID across the entire guide history. Quantities
  share their type's one model and use screen-readable badges. Item models and
  their badges remain visible through blocks, including the co-located block;
  slices govern whether their anchor is inside the inspected region. This is
  a deliberate inspection overlay. No author-defined offsets/rotations or
  per-item drag controls are introduced. Tune size/spacing against rendered
  sparse and dense examples; do not promise arbitrary-density readability.
- **Q12 — View-tool behavior:** apply slices by authored item anchor, not by
  displaced model vertices, using the same outside-slice treatment as blocks.
  Include item anchors/model extents when framing and making thumbnails, so an
  item-only guide works. Coordinate references continue to target authored
  cells/regions containing all co-located items and blocks. Addition/removal
  overlays also cover item changes and obey H; quantity-only changes identify
  added/removed unit counts without disguising the remaining live quantity.
  Resource counts remain independent of slicing, highlighting, and navigation.
  Integration with the newer slice renderer follows the later main-tree sync
  request recorded below.
- **Q13 — Asset fallbacks:** valid registered items remain valid guide content
  when their local model/texture is missing or unsupported. Show a clearly
  identifiable 3D placeholder and an asset warning naming the item, preserving
  quantities, step changes, and Resources. Unknown registry IDs remain source
  errors. Asset/pack changes rebuild affected item geometry, icons, and
  thumbnails using the existing local asset precedence; no game assets are
  bundled or fetched for this feature. Use static default item appearances;
  no component-driven state simulation is introduced.

### Examples for Q9–Q10

These examples follow the accepted Q9–Q10 decisions.

| Item source | Effective item additions | Raw budget charge |
| --- | --- | --- |
| `+ item water_bucket * 2 @ 0,0,0; 1,0,0` | 2 at each of 2 cells | 4 |
| `+ item water_bucket @ 0,0,0; 0,0,0` | 2 at the same cell | 2 |
| Two identical `+ item water_bucket @ 0,0,0` lines | 2 at the same cell | 2 |
| `+ item water_bucket * 2 @ 0,0,0..1,0,0; 1,0,0` | 2 at the first cell, 4 at the second | 6 |
| `+ item water_bucket * 20 @ 0,0,0..4,0,0` | 20 at each of 5 cells | 100 |

### View verification scenarios to retain

Verify item-only guides, solid and water blocks sharing item anchors, multiple
item types, quantity-only changes, removals to zero, same-step removals/additions,
negative/extreme coordinates, step scrubbing, thumbnails, sliced anchors with
displaced geometry, missing assets and pack switching, highlights disabled, and
dense/co-located examples. The underlying block remains present and unchanged by
an item operation. The delivery contract below includes authoring/editor and instruction behavior;
Q14 below settles instruction/overview count units.


## Accepted decision — Q14

The user answered "Q14: yes".

**Q14 — Instruction and overview units — accepted:** show block-cell and item-unit
counts separately in step +/- counts and guide-wide change totals; do not present
one mixed count as though all entries were blocks. Group item instruction rows by
operation, kind, and item ID, with item quantities summed across anchors and
per-anchor quantities retained in expandable coordinates. A line adding twenty
items at one anchor contributes twenty item additions, rather than one model or
one coordinate. Keep a stone item row distinct from a stone block row. Existing
block counts remain unchanged. This is operation counting; Resources remains the
separate chronological requirement calculation under Q7.

## Delivery contract derived from the accepted behavior

- **Authoring:** extend editor highlighting and icon-bearing completion for
  item commands and valid item IDs; offer item IDs in item commands and block
  IDs/states in block commands. Preserve folding, prose/material references,
  undo/redo, LF handling, saved drafts, sharing/imports, and last-valid-preview
  behavior. Update the worktree's shared format reference, authoring skill,
  example guide, and product documentation with the implementation.
- **Domain and tooling:** Rust owns item parsing/validation, checked quantities,
  source diagnostics, transactional deltas, reversible ECS state, resource
  accounting, authored change summaries, and snapshots. Browser TypeScript owns
  asset/model loading, placement, badges, and UI integration. CLI validation and
  inspectable output use the same domain rules as the viewer. Keep quantities
  compact; never create one ECS entity or mesh per unit merely to represent N.
- **Step presentation:** item-only changing steps are construction steps, not
  prose-only steps that can be folded into another construction step. Existing
  instruction-only grouping still applies to truly unchanged steps. Preserve
  original source-step identity, materials-excluded indicators, navigation,
  stale-source guards, and async revision/race protection.
- **Quantity overlays:** a live model's badge shows its current quantity; with
  highlights enabled, separate signed +N/-N labels identify authored additions
  and removals, including both in same-ID replacement steps. Keep remaining
  live quantities distinguishable from removal ghosts. H hides diff labels and
  ghosts while preserving live item models/quantity badges. Tune overlapping
  same-anchor geometry and badges during rendered review under provisional Q11.
- **Scope:** work exclusively in the isolated non-block-items worktree. Preserve
  the original checkout. The later user request to update from main authorizes
  integrating its read-only working-tree snapshot here. No commits, pushes, or deployment
  are authorized. Do not start implementation before final spec confirmation.

## Acceptance and review gates

1. Validate syntax, namespace/default quantity, ranges/repetitions, guarded
   pre-step quantities, mixed block/item step atomicity, overflow/budget
   preflight, and native/browser parity. Verify existing guides and format-1
   migration retain their established behavior.
2. Compare forward, backward, and direct step selection for co-located items,
   quantities, and blocks. Verify block edits do not change items and vice
   versa; rejected edits retain the last valid guide. Item-only guides and
   steps work across previews, navigation, thumbnails, and framing.
3. Verify Resources reuse/exclusion histories, final-only mode, matching block
   and item IDs, placeholder mappings, and full copied lists. Assert effective
   quantities, not model/row counts; camera, slices, selected step, and asset
   changes never alter requirement quantities.
4. Inspect rendered water/solid-block co-location, several item types, badges,
   quantity additions/removals/ghosts, slices/references, narrow layouts, missing
   assets, and pack switching. Provide rendered examples or a running preview for user review under
   Q11; agent-only screenshot inspection or source checks cannot substitute for
   the user's final visual decision.
5. Run the repository's Standards/Spec code review after implementation,
   including Rust/browser ownership, and report completed checks and remaining
   limitations. Feature completion requires resolving material findings and the
   user's provisional visual review. Publishing remains separately unauthorized.


## Final specification confirmation — accepted

The user confirmed this complete specification with “go” and authorized implementation in `/home/vanawy/.codex/worktrees/7f00/mcguide` on
`codex/non-block-items`. Confirmation approves Q11 only as the initial direction
for a rendered review; it does not mark its final appearance accepted. Preserve
the separate visual review and post-implementation code review requirements.
No commits, pushes, or deployment are included in this confirmation.


## Implementation and verification

Rust now owns quantified item parsing/validation, checked budget preflight,
coalesced quantity deltas, reversible ECS groups, authored rows, and distinct
item/block stock pools. The browser loads actual item models, places stable
co-located groups, and renders live and signed-change badges using shared theme
tokens. Item-only guides, missing model/texture warnings, pack switching,
authoring completion, Resources/Copy list, and portable documentation are wired.

[Verification](../../VERIFICATION.md) records native/WASM/browser checks and the
two-axis code review. [The item example](../../examples/items.mcguide) includes
co-located water/buckets, quantities, partial removals, and reuse. Agent-rendered
examples exist for desktop, narrow layout, removals, Resources, and an item-only
scene. Q11 remains pending until the user judges those results.


## Mob-marker extension — accepted

The user requested marking villagers/mobs "same way as items", after discussing
static villager-head-style markers. This extends the active work; it does not
replace or approve Q11's pending rendered review.

### Accepted intent

Guide mobs are explicit quantified markers at build coordinates, with the same
persistence, co-location, transactional removal/addition, Resources contribution,
reuse/exclusion, operation-budget, step/instruction, and view-tool behavior as
guide items. Mob counts remain a separate kind from item units and block cells;
a mob marker never silently becomes a spawn-egg item requirement. Existing item
behavior stays in scope. Static markers do not add entity simulation.

### Extension decisions

Q16–Q17 below settle syntax, pinned plain-type coverage, and static head/named
fallback presentation. The user authorized implementation with “go”. Q11's visual
acceptance gate applies to the combined marker presentation.


## Main working-tree synchronization

The user requested including the updated main branch/tree. Initially local
`main` and fetched `origin/main` still resolved to `c1b92c6`; the update was
uncommitted work in the original main checkout. After backing up all 39 local
feature files and capturing main's 40 changed/new files, three-way file merges
integrated that read-only snapshot. Main then committed the slice update as
`ba01009e5bcbd5f4e9312e693498f0b80c7b1c40`. The final committed delta was
reconciled and this branch's base advanced to that revision without changing its
working files. Item work and integration fixes remain uncommitted; no new commit,
push, or deployment was created here. The original checkout was not modified.
Backups/snapshot are under `.tools/before-main-update/`.

The imported slice toolbar, six handles, context compositor, latest-position
queue, tab-local recovery, examples, and documentation coexist with item state
and accounting. Item anchors extend slice limits and framing; inside markers
remain inspection overlays, and outside live markers follow Outside opacity.
Mob markers now share the counted-marker implementation described below.


### Mob extension — Q16–Q17 accepted

The user's "same way as items" request already settles quantified persistence,
co-location, Resources, reuse/exclusion, transactional replay, budget, navigation,
and view-tool semantics. These are inherited; do not re-interview them.

- **Q16 — Command/type scope:** `+ mob villager * 2 @ 0,0,0` and
  `- mob villager @ 0,0,0`, with the same optional quantity, points/ranges,
  namespace defaults, and format-2 extension policy as items. Prose references
  use explicit `[mob:villager]` / `[mob:cod]` to distinguish a mob from an item
  such as `[cod]`; existing item/block reference behavior remains unchanged. Validate against
  all mob types in the pinned Java 26.3 client. Keep plain type IDs initially:
  no professions, ages, equipment, NBT, behavior, or mob placeholders. Count mob
  units separately from block cells and item units, with no spawn-egg conversion.
- **Q17 — Appearance:** use static head-style markers. Include a verified
  villager head with nose using the loaded local villager texture, and reuse
  supported head/skull models for other covered mobs. For a valid mob lacking
  supported head geometry, show a clearly labeled 3D marker naming its type.
  This covers every valid mob ID without implying a verified head model for
  every species. Keep the existing quantity/diff badges and provisional Q11
  rendered-review gate. Do not introduce full-body entity rendering.

The user confirmed this complete two-question extension with "go", authorizing
mob implementation.
Commit, push, and deployment remain unauthorized.

### Mob research evidence

Read-only inspection of the local Java 26.3 client verified typed `EntityTypes`
constants, public registry access, and Mob inheritance as a possible source of a
pinned mob-ID catalog. `EntityType.getBaseClass()` is unsuitable (always returns
Entity); category/attribute membership alone also cannot distinguish mobs from
all other living entities. A registry export should verify concrete generic field
classes against Mob inheritance and record the pinned client/provenance.

The local villager texture is 64×64. Client model bytecode verifies an 8×10×8
head at texture offset (0,0), and a 2×4×2 nose at offset (24,0) translated by
(0,-2,0) relative to its child. No villager asset JSON model exists. The pinned
renderer includes several native head/skull models but no generic entity renderer
or villager head. Static custom head geometry can consume local textures; all
UV orientation and marker appearance require rendered verification. No Minecraft
assets or source are to be bundled/versioned by this extension.


### Follow-up main synchronization — 2026-12-10

The user's next main update is integrated through
`35450351a350817b94b69ae070554efaccbd25c4` (selected-step slice bounds).
A three-way merge preserved the in-progress item/mob work; the branch base was
advanced without a feature commit. The original checkout remained untouched.
The pre-merge backup is `.tools/before-main-3545035/worktree.tar.gz`.
Snapshot bounds include live item/mob anchors, so selected-step slice controls
follow the marker-aware bounds while explicit saved cuts retain main's semantics.

### Mob implementation

Shared counted-marker parsing, validation, replay, and stock accounting distinguish
item and mob kinds even for a shared ID such as cod. The registry exporter records
90 mob types from all 161 pinned entity types using concrete Mob inheritance.
The browser provides villager head/nose geometry with local textures, supported
native heads/skulls, and named fallback markers for other valid types. Explicit
mob prose references, completion, resource units, badges, slicing, framing, and
thumbnails use the same validated snapshot seam as items. Game assets remain local.
Q11's final appearance approval remains pending the user's rendered review.


### Camera-facing markers — user amendment, 2026-12-10

After rendered review, the user reported the zombie head changing oddly during
camera movement and requested that items always face the camera. Item and mob
markers now retain a fixed icon pose relative to the camera while their anchor
positions and per-cell slots stay fixed. Addition/removal outlines share that
facing frame; quantity badges retain their existing camera-facing placement.
The item-light basis follows the camera too, avoiding apparent darkening/spinning
as the camera orbits. This applies to perspective, orthographic, thumbnails, and
outside context. No entity-facing state or source-format syntax is introduced.


### Release approval — 2026-12-10

After checking the camera-facing fix, the user said “ok good to push deploy”.
This accepts the rendered implementation and supersedes earlier pending Q11 and
publication restrictions in this chronological record. Commit, push, and deployment
are now authorized. The repository and installed authoring skill must include
item/mob commands, explicit mob references, separate resource units, shared raw
operation budgeting, and camera-facing marker behavior.
