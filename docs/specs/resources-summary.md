# Build-wide resources summary

Status: complete contract approved by the user at Q120 on 2026-12-06, following decisions Q112–Q119 and the Q111 priority decision. Priority 6. Implemented in v2; see [VERIFICATION.md](../../VERIFICATION.md) for automated coverage and remaining browser checks.

## Guide-item extension

The approved [guide-items contract](guide-items.md) extends stock accounting to
explicit item units in a separate pool from block cells, even for matching IDs.
Materials-excluded item additions supply shortfalls under the same chronology
and final-credit rules. Existing block-only behavior below remains unchanged.

## Materials-excluded steps — approved extension

Optional format-2 `exclude-materials: true` steps introduce already-available
blocks while retaining replay, validation, previews, and instruction quantities.
The [exclusion contract](exclude-materials.md), approved on 2026-12-07 and
implemented locally, extends the counting rules below: reuse stock before
supplying shortfalls, retain chronological additional needs in whole-guide mode,
and credit actual supplied stock against final-build counts. Relevant unresolved
stock can make totals incomplete even without a positive unresolved requirement.
The temporary-material toggle remains a separate control. Guides without the
field retain the original peak/final contract below.

## Requested outcome and inherited scope

Provide a resources button showing requirements across the guide, with an option to exclude temporary resources absent from the completed final build. Reader-selected placeholder replacements must be considered. Current step-change totals remain authored operation counts, not this new summary. The instruction-row quantity/icon refinement is separately approved for v2 in [its design contract](instruction-rows.md).

Retain source-only authoring, shared Rust validation, reversible logical steps, approved ranges/overlap coalescing/budgets, live local placeholder choices, and the light design system. This feature does not rewrite source or change replay. Resource calculations should use validated coalesced deltas rather than raw duplicate range visits; raw budget accounting remains separate.

## Accepted decisions — Q112–Q119

- **Q112 — Units/grouping:** initially count placed block cells grouped by resolved concrete block ID, combining orientation/property variants. Label the quantities as block counts. Do not claim exact inventory-item, crafting, drop, bucket, or multiblock-placement costs; these require additional domain rules/data. Two authored door cells count as two block cells under this initial model, and redstone-wire blocks are not silently converted to inventory redstone items.
- **Q113 — Temporary filter:** default Include temporary to on. Turning it off calculates requirements from the completed final build after the last step, independently of selected step, camera, or slices. Q116 settles include-temporary peak/reuse counting.
- **Q114 — Reader mappings:** use current resolved placeholder choices and refresh the summary live. Concrete choices contribute their selected blocks, None contributes no requirement, and unassigned IDs contributing to the selected summary scope remain separately labeled unresolved entries. Clearly mark the summary incomplete when such entries contribute, rather than presenting a fully determined total. An unassigned ID used only temporarily does not make final-only totals incomplete when it is absent from the final build.
- **Q115 — Entry/UI:** add a Resources button to the instruction header plus View → Resources, opening a readable whole-guide summary dialog with the temporary filter and material icons/adjacent quantities. It does not navigate steps, alter slices, or edit the guide. Follow the light theme and keyboard/dialog conventions.

- **Q116 — Reuse/counting:** with Include temporary on, use the peak simultaneous live count per resolved block ID over the whole guide, assuming removed block units can be reused. Removals precede additions within a step, consistent with logical replay. Ten stone cells placed, removed, and used again require a peak of ten, not twenty total placements. Display the reuse assumption clearly; this remains a block-cell estimate, not a Minecraft drop/loot guarantee. When multiple IDs resolve to the same block, merge their live contributions before finding the peak rather than summing independent per-ID peaks.
- **Q117 — Find/display rows:** provide search by readable block name or ID, default alphabetical order with stable ID tie-break, and optional quantity-descending sorting. Display exact integer block counts with icons after names and quantities immediately beside them. Do not invent stack/item units from the absent metadata.
- **Q118 — Invalid/pending drafts:** keep a summary for the last valid guide available, clearly marked stale while source has errors or awaits validation. Reader changes still refresh that valid guide's resolved counts. No valid guide means an unavailable summary/clear empty state, rather than misleading zero requirements or a partial invalid result.
- **Q119 — Copy list:** offer Copy list as plain text for the entire active summary mode, independently of the search-filtered visible rows. Include mode, exact counts/IDs, relevant unresolved placeholders/incomplete status, and the reuse assumption when applicable. Use the existing clipboard success/fallback conventions. No extra structured export or crafting report in the initial feature.

## Counting contract

This feature reports block-cell counts. Group ordinary and resolved placeholder contributions by concrete block ID, ignoring state properties such as orientation, waterlogged state, door half, or slab type. Preserve the separate authored-ID rows in step instructions; the resources dialog is the place to combine them. An item icon is presentation, not an item-cost conversion. Two door cells count as two block cells; a double-slab cell counts as one. No crafting, block-to-item, stack-size, bucket, recovery-yield, or multiblock-placement conversion is inferred.

Resolve the current reader choice consistently across the whole guide before counting: a concrete placeholder contributes its chosen block ID; None contributes nothing; an unassigned placeholder contributes to its own unresolved-ID entry. Start with empty live counts and use validated effective/coalesced deltas. For each step, subtract its removals before adding its additions. Maintain current live counts and the maximum live count reached per resource key.

With Include temporary on, show each key's maximum live count over all steps. The model assumes removed block units of the same ID are reusable, including within a replacement step. Merge all simultaneous contributions to one concrete ID before measuring its peak. Do not sum separate peaks for placeholders that happen to resolve to that ID. Display a concise assumption label such as “Assumes removed blocks are reused.” Actual Minecraft recovery/placement behavior can differ; the block-count model is the agreed unit, not an exact survival-inventory calculation.

With Include temporary off, show only live counts after the final step. A material that peaks at 100 and finishes at 20 shows 20, rather than retaining its temporary excess merely because that ID still exists. Keys whose final count is zero are absent. An empty final build can therefore have nonzero whole-guide requirements and zero final-build requirements.

Use the same mode formula for unresolved entries, keeping each placeholder ID separate. Mark the summary incomplete only if an unresolved entry has a positive quantity in the active mode. For example, an unassigned temporary support removed before the final step affects whole-guide mode but does not make final-build mode incomplete. Known requirements can be shown as a subtotal; do not present unknown choices as a completed concrete-material total. Resolving multiple IDs to the same block can change their combined peak, so recompute rather than adding unresolved subtotals to a known concrete peak.

If displaying an overall known count, sum the active-mode quantities across concrete IDs. In whole-guide mode this sums per-type peaks, which may occur in different steps; it is not the maximum number of all blocks simultaneously present. Label it consistently as block requirements/subtotal. Do not include unresolved quantities in a supposedly complete concrete total. Guide change totals and the expansion budget remain separate authored/logical metrics, including None operations and raw duplicate visits as already specified.

## Acceptance examples for counts

Each row describes a valid independent history; quantities refer to distinct cells and appropriate explicit removals.

| History / mapping                                                  | Include temporary on                       | Include temporary off   |
| ------------------------------------------------------------------ | ------------------------------------------ | ----------------------- |
| Place 10 stone, remove them, then place 10 stone again             | Stone 10                                   | Stone 10                |
| Stone peaks at 100 and ends at 20                                  | Stone 100                                  | Stone 20                |
| Place 5 dirt, later remove all                                     | Dirt 5                                     | Dirt absent             |
| Remove 10 stone and add 10 stone elsewhere in the same step        | Stone peak stays 10                        | Stone 10                |
| 3 X-axis and 4 Z-axis oak-log cells coexist                        | Oak log 7                                  | Oak log 7               |
| A has 10 cells, is removed; later B has 10. Both map to stone      | Stone 10, not 20                           | Stone 10 if B remains   |
| A and B have 10 cells each simultaneously, both mapped to stone    | Stone 20                                   | Stone 20 if both remain |
| Unassigned roof has 4 cells, is removed; then 2 stone cells remain | Stone 2 plus unresolved Roof 4; incomplete | Stone 2; complete       |
| The previous roof is mapped to stone                               | Stone 4                                    | Stone 2                 |
| The previous roof is mapped to None                                | Stone 2                                    | Stone 2                 |
| Stone 10 is removed before dirt 10 is placed                       | Stone 10 + Dirt 10; known sum 20           | Dirt 10                 |
| Two door-half cells / one double-slab cell remain                  | Door 2 / slab 1                            | Door 2 / slab 1         |

## Dialog, stale state, and copying

Add Resources to the instruction header and View menu. Open a light-theme modal summary with Include temporary initially on, exact integer quantities, readable names/icons, search, and sort controls. Names precede their icons, and quantities sit beside them using the approved v2 instruction-row spacing. Use alphabetical order with a stable full-ID tie-break; quantity sort is descending with the same stable alphabetical/ID tie-break. Search matches readable names or IDs, including unresolved placeholder labels/IDs. Zero-quantity keys do not appear in the active mode. Explain whether the dialog is showing whole-guide peaks or final-build counts.

Search filters visible rows, not calculation scope or Copy list. Keep any summary totals tied to the complete active mode rather than silently changing them with search. Show an honest empty-results state for search and a distinct empty-requirements state when the active mode contains no blocks. The dialog does not select steps, change slices/projection/camera, configure blocks, or edit source; placeholder choices continue to be made in their existing pane.

Recompute for accepted guide changes and reader mappings. Properties-only mapping changes that retain the same concrete ID do not change numeric requirements. Changes of selected step, camera, slices, or H do not change the summary. On invalid/pending source, continue showing the last validated guide with a clear stale indication; reader choices update that guide's counts. No valid guide means “No validated guide yet,” with no partial result or false zero total. Unresolved status and stale status are independent and may both apply.

Copy list serializes the entire active-mode result, not only search matches, as readable plain text with mode, concrete names/IDs/counts, unresolved IDs/counts, incomplete status where relevant, and the reuse assumption for whole-guide mode. If based on a stale preview, include that status too. Copy a stable result snapshot at activation; later source/mapping changes do not rewrite previously copied text. Show success only after clipboard success, and provide selectable text/manual copying when unavailable or denied. This copy action does not write a file or introduce a structured export/CLI report.

## Implementation boundaries and verification

Calculate from validated compiled deltas, with a resource-key resolution seam for the current reader choices. Keep counting independent from rendering, inventory icons, and current ECS step selection. Use checked count arithmetic and deterministic ordering; a calculation error is not silently clamped to zero. Do not build every full step snapshot, expand ranges again, recount raw duplicate entries, or revalidate source merely because the user changes steps or searches the dialog.

Cache/invalidate by accepted guide and relevant mapping revision. Keep large calculations away from interactive controls, with a calculating state where needed. A completed result for an old guide/mapping must not overwrite newer counts. Asset revisions may update icons without changing quantities. Local None/unassigned choices never change guide validity, operation-budget approval, source text, dirty state, or saved/shared files.

No source metadata or additional file-format version is required. Keep this compatible with the approved format-2 implementation and standalone CLI validation; do not add a CLI summary command or exact inventory machinery in this initial feature. The already approved v2 instruction-row refinement is part of the same implementation scope, not an indefinitely deferred note. Update product documentation/AI guidance to describe the summary's block-count/reuse units rather than claiming exact item requirements.

Required checks to implement; no new resource-summary feature tests have run yet:

1. The count table, independent placeholder resolution, same-step removals-before-additions, different state variants, and merged peaks pass meaningful pure counting tests using valid coalesced histories.
2. Range duplicate warnings coalesce effective requirements once while raw operation-budget accounting stays unchanged. Source conflicts do not produce a partial summary. None does not bypass logical occupancy/removal validation or limits.
3. Final-only mode excludes zero/finally absent keys and temporary excess of IDs that remain. Unresolved-only-temporary entries make only whole-guide mode incomplete. All-None/empty visible builds are handled without changing authored change totals.
4. Dialog entry points, default filter, keyboard/focus handling, search, both stable sort orders, exact counts, names/icons/nearby quantities, unresolved/stale labels, and distinct empty states work at narrow and wide layouts.
5. Mapping/source revisions refresh the correct counts; properties-only changes, step navigation, slices, camera, H, and asset changes obey the specified calculation boundaries. Delayed calculations cannot overwrite a newer guide/mapping.
6. Copy list includes all active-mode entries/status even under search, preserves exact IDs/counts, handles clipboard failures, and changes no source or file. Existing per-step placeholder rows retain their agreed uniform None format.

## Confirmation

The user confirmed the complete contract at Q120 on 2026-12-06. No feature implementation has started. Editor step-number inlay hints are the next and last queued feature specification.

## Repository evidence

A read-only inspection found only block allowed/default properties, item IDs, labels, and kinds in the current registry/catalog. No recipe, loot/recovery, stack-size, block-to-item, or multiblock-placement-cost metadata is vendored or processed by the application. Examples: the registry distinguishes `redstone_wire` blocks from `redstone` items, water/lava blocks from bucket items, and door/slab properties without conversion quantities. These facts motivate the Q112 unit decision; they do not establish Minecraft recovery rules.

Compiled steps retain normalized additions and exact pre-removal states. Prefix counts over chosen resource keys can produce final and peak live quantities without constructing a full snapshot for every step. Replay removes before adding, but this alone does not establish that removed blocks are recoverable as inventory. Existing per-step rows group by operation and full state; the new whole-guide grouping is a separate policy.

Sources: [registry](../../crates/mcguide-core/src/registry.rs), [data provenance](../../crates/mcguide-core/data/26.3/sources.json), [block data](../../crates/mcguide-core/data/26.3/blocks.json), [item data](../../crates/mcguide-core/data/26.3/items.json), [compiled model](../../crates/mcguide-core/src/model.rs), [compiler](../../crates/mcguide-core/src/compile.rs), [ECS replay/grouping](../../crates/mcguide-engine/src/lib.rs), [instruction rows](../../web/src/main.ts), [placeholder contract](placeholders.md), [range contract](cuboid-ranges.md). No new feature code or runtime measurements have been produced for this interview.
