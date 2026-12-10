# Materials-excluded steps

Status: complete contract approved by the user with “go for it” on 2026-12-07,
including Q11. Implemented locally; see [VERIFICATION.md](../../VERIFICATION.md)
for automated and rendered checks.

## Guide-item extension

The approved [guide-items contract](guide-items.md) extends stock accounting to
explicit item units in a separate pool from block cells, even for matching IDs.
Materials-excluded item additions supply shortfalls under the same chronology
and final-credit rules. Existing block-only behavior below remains unchanged.

## Accepted decisions

- **Q1 — Field:** optional step-level `exclude-materials: true` or `false`,
  default false. It belongs before `description:`. Duplicate fields and any
  other values are validation errors. It applies only to its own step.
- **Q2 — Meaning:** excluded additions represent already-available blocks. They
  require no additional materials and can supply later placements after removal,
  under the existing reusable-block assumption. Ten excluded stone cells removed
  and reused elsewhere require zero additional stone. Do not skip their deltas
  during accounting.
- **Q3 — Presentation:** replay, previews, validation, highlights, and authored
  instruction counts stay unchanged. Show a Materials excluded indication and
  explain exclusion in Resources and Copy list.
- **Q4 — Compatibility:** optional format-2 extension. Existing guides keep their
  behavior; format 1 must migrate before using it. Update Rust validation, editor
  completion, documentation, and AI authoring guidance together. Older viewers
  may reject files using the new field.
- **Q5 — Availability timing:** excluded blocks become available only when their
  original source step is reached. Process availability chronologically; later
  excluded additions never reduce an earlier material requirement. Placing ten
  normal stone cells, removing them, and later introducing ten excluded stone
  cells still requires ten stone for the earlier work.
- **Q6 — Combined-step labels:** attach the Materials excluded indication to the
  flagged original source step inside a combined instruction card. Do not label
  an entire mixed card as excluded; excluded preparation instructions do not
  exclude a normal construction step's materials.
- **Q7 — Repeated placements and reuse:** additions consume reusable stock before
  requiring more stock, regardless of that stock's origin. Excluded additions
  supply only the shortfall without adding a material requirement. Repeated
  excluded placements cannot multiply supply: introduce ten excluded stone,
  remove and re-place them in another excluded step, then add ten ordinary stone
  alongside them; the guide requires ten additional stone.
- **Q8 — Placeholder identity:** resolve the current reader mappings across the
  entire guide before accounting. Pool reusable stock by resolved block ID,
  ignoring state properties; different placeholders mapped to the same concrete
  ID share stock. Unassigned placeholders retain separate pools. None supplies
  and consumes nothing. Recompute the chronological history after mapping changes.
- **Q9 — Final-build counts:** credit supplied reusable stock against final
  counts of the same resolved block ID, regardless of which authored cells
  survive. Introduce ten excluded stone, add ten ordinary stone alongside them,
  then remove the excluded stone: Include temporary on reports ten needed during
  construction; off reports zero additional stone for the final build. Whole-guide
  requirements retain earlier needs under Q5; final-only counts omit temporary
  needs and do not track cell provenance.
- **Q10 — Unresolved supplies:** mark the active summary incomplete when an
  unassigned supplied material could change its counts through reuse, even if
  that material itself requires zero additional blocks. For example, remove ten
  excluded unassigned placeholder cells before adding ten ordinary stone; choosing
  stone for that placeholder could lower the stone requirement from ten to zero.
  An absent positive requirement row alone does not establish completeness.

## Accepted presentation — Q11

When unresolved supplies could affect the active counts, show a separate note
such as “Unassigned supply: Roof — choose a block to check reuse.” Include the
affected placeholder names/IDs and the incomplete status in Copy list too. Keep
these supplies distinct from positive additional-material requirement rows; do
not invent a positive missing-material quantity for a zero-cost supply.

## Counting contract derived from Q2 and Q5–Q9

Account over original source steps, not combined presentation groups. Resolve
reader choices first. For each resolved resource key, start with zero live
blocks, zero total stock, zero supplied stock, and zero additionally needed stock.
All counts describe block cells, not inventory items or Minecraft recovery yields.

For each step:

1. Apply all effective removals, reducing live counts and making their stock
   reusable. Total stock, supplied stock, and already-needed stock do not decrease.
2. Apply effective additions to live counts. Reuse existing stock first; if live
   demand exceeds total stock, increase stock by exactly that shortfall.
3. If this source step is materials-excluded, classify the shortfall as supplied
   stock. Otherwise classify it as additionally needed stock.

Whole-guide mode (Include temporary on) reports the additionally needed stock
accumulated over the chronological history. Later supplies never reduce it.
Final-only mode reports the part of final live demand not covered by supplied
stock of the same key: zero when supplied stock covers the final demand, otherwise
the difference. Supplied stock means actual shortfalls filled by excluded steps,
not the sum of all excluded placement operations.

Use the existing checked arithmetic and coalesced effective deltas. A removal
invariant failure is an error, not a count silently clamped to zero. A valid
shortfall or final credit calculation can intentionally produce zero. Guides
without excluded additions retain the existing peak/final results.

## Removal and replacement consequences

The flag affects how addition shortfalls are supplied; it never suppresses a
removal or its validation. Same-ID replacements reuse removed stock, including
property-only changes and different placeholders mapped to that same ID. A
different-ID replacement releases the old ID's stock and introduces demand for
the new ID. Excluded steps supply any new-ID shortfall; normal steps require it.

Instruction-only, empty, and removal-only steps remain valid. Their exclusion
flag supplies no blocks because they have no additions. Retain the source-step
indication under Q6 rather than extending it to a combined construction step.

## Unresolved results and inherited behavior

Keep unassigned placeholders separate during provisional counting. A positive
unresolved requirement remains incomplete under the existing Resources contract.
Additionally, Q10 covers unassigned supplies whose possible mappings could change
the active result. Evaluate relevance for the selected mode; neither a zero-cost
supply nor the absence of an unresolved requirement row proves completeness.
Mapping changes recompute the entire stock history, including actual supplied
shortfalls, rather than relabeling or summing previously calculated rows. Removed
unassigned stock originating in normal steps can also affect later supply credits.
With multiple interacting unassigned stock histories, retain a conservative
incomplete indication until choices are resolved; pairwise-equal totals do not
prove that combined mappings are independent. Fixed supplies placed before any
stock is released and left in place do not affect additional requirements.

Retain last-valid-guide/stale behavior, race protection, full-summary copying,
search and sort semantics, and keyboard/focus conventions from the baseline.
Zero additional requirements and unresolved supplies must not produce a
misleading claim that all material choices are settled. Explain the exclusion
and reuse assumptions in both Resources and Copy list.

## Acceptance examples

Each row is an independent valid history. “Excluded” describes additions in a
flagged source step; removals always run first. Quantities are additional block
requirements, after current reader mapping and stock reuse.

| History | Include temporary on | Include temporary off |
| --- | --- | --- |
| Add 10 excluded stone; remove them; add 10 normal stone | Stone 0 | Stone 0 |
| Add 10 normal stone; remove them; add 10 excluded stone | Stone 10 | Stone 10: the existing stock was reused |
| Add 10 excluded stone; move them in another excluded step; add 10 normal stone alongside | Stone 10 | Stone 10 |
| Add 10 excluded stone and then 10 normal stone; remove the excluded cells | Stone 10 | Stone 0 |
| Add 10 normal stone and then 10 excluded stone alongside; remove the excluded cells | Stone 10 | Stone 0: whole-guide need remains unchanged |
| Add 10 excluded stone; replace them with a different stone state | Stone 0 | Stone 0 |
| Add 10 normal stone; replace them with 10 dirt in an excluded step | Stone 10 | No additional blocks |
| Remove 10 excluded Roof mapped to stone; add 10 normal Walls mapped to stone | Stone 0 | Stone 0 |
| Remove 10 excluded unassigned Roof; add 10 normal stone | Provisional stone 10; incomplete because Roof may supply stone | Provisional stone 10; incomplete for the same reason |
| Same previous history, Roof mapped to None | Stone 10; no Roof contribution | Stone 10; no Roof contribution |

Zero requirement rows may be omitted under the baseline; the table uses zero
explicitly to make expectations clear. The separate supply note follows Q11.

## Delivery and verification scope

Update parsed and compiled step metadata, format-2 validation, editor completion,
Resources calculation/results and worker transport, source-specific indicators,
Copy list, format/product documentation, and AI authoring guidance together.
Preserve format-1 migration and all existing replay/occupancy invariants.

Verify the acceptance histories, repeat/replacement cases, placeholder mappings,
same-step reuse, coalesced ranges, unresolved/stale states, copying, and ordinary
guides without the field. Inspect the rendered indicator and Resources states,
including combined cards and narrow layouts. Verification results are recorded
in [VERIFICATION.md](../../VERIFICATION.md).

The separately reported [error-feedback issue](error-feedback.md) is not part of
the materials-exclusion implementation contract.

The [existing resource contract](resources-summary.md) and
[domain glossary](../../GLOSSARY.md) provide the current terminology and baseline.
