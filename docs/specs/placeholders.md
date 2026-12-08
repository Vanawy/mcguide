# Reader-configurable placeholder blocks

Status: complete contract approved by the user at Q110 on 2026-12-06, following decisions Q93–Q109. This is priority 5. Implemented in v2; automated coverage and remaining browser checks are recorded in [VERIFICATION.md](../../VERIFICATION.md).

## Requested outcome and inherited scope

The author can use multiple distinct special block IDs. Each reader independently substitutes each ID with any block or with no block; different IDs can resolve to different blocks in one guide. This is reader configuration, alongside source-only geometry authoring rather than viewport block editing.

The unshipped file-format extensions share planned format 2 and a single valid-version-1 migration. Retain the approved range, source-editing, LF, operation-budget, conflict-diagnostic, local-file, and sharing contracts. The build-wide resources summary remains a separate unranked feature; current per-step rows follow this contract.

## Accepted decisions — Q93–Q109

- **Q93 — Mapping scope:** one reader choice per placeholder ID applies across the whole guide and all steps. Changing it updates the viewer without rewriting the authored placeholder IDs or commands. Different IDs retain independent choices even if currently mapped to the same block.
- **Q94 — Initial state:** unassigned IDs remain clearly marked placeholder cubes, distinguishable from ordinary Minecraft blocks, and do not prevent opening/viewing the guide. Unassigned is distinct from an explicit reader choice of no block. Concrete presentation rules appear below.
- **Q95 — Local persistence:** retain reader choices in the current workspace/browser draft recovery. Opening/importing another guide starts fresh choices. Source Save/Save As and embedded sharing retain authored placeholders and exclude reader substitutions. Q100 and Q108 settle editing/restoration details.
- **Q96 — ID syntax/discovery:** reserve `placeholder:<name>` for these special IDs in format 2, for example `placeholder:roof` and `placeholder:trim`. Discover IDs from build commands; no separate declaration is required. Reuse the current identifier grammar for names. Q104 settles reference-only/unused identifiers; editor integration appears below.

- **Q97 — Logical identity and None:** validation/replay retain authored placeholder IDs and occupied cells independently of the reader mapping. Removal expects the authored placeholder ID, not its selected concrete block. None omits rendered geometry/placement work but does not erase the logical cell: replacing it still requires an explicit removal. Two IDs mapped to the same block remain different logical states. Existing additions/removal guards, replacements, reverse replay, raw operation-budget accounting, and compatible-overlap rules apply to authored states rather than resolved appearance.
- **Q98 — Properties:** initially prohibit property lists on placeholder commands, with a clear validation error. Let the reader select one concrete block state per ID, with registry defaults and optional property controls. Use distinct IDs when different concrete states/orientations are required. This keeps placeholder source independent of the properties supported by a later reader-selected block and preserves the ability to select any eligible block or None.
- **Q99 — Eligible replacements:** offer all non-air blocks in the pinned Java 26.3 registry, including technical/non-inventory blocks, not just blocks with ordinary inventory items. Use the explicit None option instead of an air block. Reject item-only IDs, mod-only IDs, invalid properties, and recursive placeholder-to-placeholder mappings. Resource packs change assets, not the accepted registry. This does not promise simulation/entity behavior beyond the existing viewer scope.
- **Q100 — Editing persistence:** retain mappings for unchanged IDs during source edits. New IDs start unassigned; keep removed IDs' choices in a workspace-local cache so undo/reintroducing the same ID restores them. Renaming creates a new ID with no inferred mapping transfer. Persist this cache with the current draft; clear it when a different guide is opened/imported. Invalid edits must not drop cached choices merely because compilation has no valid new guide.

- **Q101 — Controls:** provide a docked Placeholders pane through View → Placeholders and Alt+4, following existing pane-toggle conventions. List all IDs used across the guide, with searchable block choices/icons, valid state-property controls, explicit None, and per-ID/all reset to unassigned. Keep viewport navigation available; controls configure reader substitutions, not per-cell geometry editing. Detailed responsive placement must follow the existing light design system.
- **Q102 — Live updates:** a valid mapping change immediately updates the scene, addition/removal overlays, thumbnails, instruction rows, and reference labels/icons. Keep current step, camera, projection, slices, and active coordinate-reference target. Reject an invalid concrete state without replacing the prior mapping; authored source and dirty state do not change because of reader configuration.
- **Q103 — Instruction rows/counts, amended by user:** keep each authored placeholder ID separately identifiable in per-step rows even if multiple IDs resolve to the same block. Use the same row structure for concrete and None choices: `Roof → Stone [icon] ×12` or `Roof → None ×12`. Do not replace the None row with a different Skipped format. Unassigned rows request a choice. None requires no material, while its displayed quantity is the authored logical operation count. Guide/step change totals and raw operation-budget accounting remain authored/logical, independent of mapping. The separate future resources-summary feature can later aggregate resolved requirements.
- **Q104 — Prose references:** support `[placeholder:roof]` in material-reference contexts, including titles/descriptions/fold labels, when that ID is used by a build command. Show the placeholder label plus current concrete name/icon, or unassigned/None state, updating with reader choices. If a placeholder ID appears only in prose, retain a readable unknown-reference warning and do not invent a mapping entry. Keep ordinary material references unchanged.
- **Q105 — Visibility and bounds:** None creates no geometry, removal ghost, or block highlight; unassigned uses its marked cube. Recompute exposed faces/culling for resolved visibility. Use visible resolved geometry for Frame build and thumbnail framing, while keeping authored all-guide coordinates for stable slice-control extents. Coordinate-reference region outlines can still point to None cells as empty regions. Mapping changes themselves never reframe the camera.

- **Q106 — Invalid/pending source:** keep reader controls available for the last valid preview while source edits are invalid or awaiting validation, with a clear stale-preview indication. List/resolve the IDs from that preview, not a partially invalid new world. Mapping changes still do not alter source, clear errors, or imply the draft is valid. If there is no valid preview, show no configurable world yet. Retain the workspace cache through invalid drafts. Coordinate-reference actions continue following their separately approved disabled-while-stale rule.
- **Q107 — CLI contract:** validate and snapshot logical placeholder IDs without requiring reader substitutions. CLI snapshots retain the authored IDs/property-free states; no substitution flags or mapped/baked file export in the initial feature. Source migration/sharing likewise preserve authored placeholders. Update the portable AI skill with these semantics, examples, validation, and budget rules.
- **Q108 — Recovery:** revalidate recovered concrete IDs/properties against the pinned registry. Reset only invalid choices to unassigned, preserve other valid choices, and show one grouped notice. A local-storage failure leaves current in-memory choices usable with a nonblocking persistence notice; it does not invalidate source or change selected blocks silently.
- **Q109 — Changing selected block:** when a reader selects a different concrete block ID, initialize that choice with the new block's registry defaults rather than copying property values from the previous block. Property edits then apply to that ID's selected state. Reset returns to unassigned; None remains an explicit separate choice. No automatic property migration between block types in this initial version.

## Format and logical validation

Only the exact lowercase namespace `placeholder:` is special. Its nonempty name follows the existing identifier-part grammar: lowercase ASCII letters, digits, `_`, `-`, `.`, and `/`. For example, `placeholder:roof`, `placeholder:trim`, and `placeholder:beam/east` are distinct IDs. Bare `roof` still means `minecraft:roof`; it is not shorthand for a placeholder. Reader None is a choice, not a special source ID: an authored `placeholder:none` is simply another named placeholder.

Discover used IDs from parsed build commands across all steps before resolving material references, so an early title/description may refer to a placeholder introduced in a later step. Comments, escaped prose, and text merely resembling commands do not declare IDs. No separate declaration, default concrete block, per-step mapping, or placeholder property schema is introduced.

Both addition and removal commands accept property-free placeholder IDs with the approved point/range/semicolon grammar. Any property list on a placeholder command is an error, including removal guards; show a useful source location and explain that reader state belongs to the substitution control. Concrete Minecraft blocks retain their existing defaults/guards. Placeholder state in the validated logical world is its authored ID, with no Minecraft property defaults applied.

Logical validation precedes reader resolution. Every placeholder occupies its authored cell regardless of unassigned/concrete/None choice. Adding onto it needs the same explicit removal as any occupied cell. Removing it must name the same authored placeholder ID, even when its visible block matches a literal block or another placeholder. Removing an absent placeholder remains an error. Replacements apply removals before additions regardless of text order, and reverse replay restores exact logical identity.

Within-step compatible duplicates of one placeholder ID coalesce with a warning under the range contract. Different placeholder IDs, or a placeholder versus a concrete block, conflict at the same addition coordinate even if their rendered replacements match or both are None. Replacements still require an explicit removal. Raw authored visits count toward the operation budget before coalescing; setting None or leaving IDs unassigned never bypasses validation or grants more budget.

## Example

```mcguide
mcguide 2
minecraft: 26.3
name: interchangeable-trim
title: Interchangeable bridge trim
begin
description:
Choose [placeholder:roof] and [placeholder:trim].
+ placeholder:roof @ 0,0,0..2,0,0
+ placeholder:trim @ 0,1,0
end
begin
description:
Replace the center at @1,0,0.
- placeholder:roof @ 1,0,0
+ stone @ 1,0,0
end
```

This guide has six raw operations: four additions in the first step, then one removal and one addition. It remains valid for any eligible independent roof/trim choices, including None. If roof is None, the first step's roof row is `Roof → None ×3`, and the second step still removes its logical center before adding stone. Replacing that removal with `- stone` is an ID mismatch even if the reader chose stone for roof. Source never changes when the reader chooses a replacement.

## Resolution, presentation, and controls

Reader choice is one of unassigned, None, or a validated normalized concrete block state. A concrete choice resolves every occurrence of that ID across every step to the same current state. Changing the block ID starts from that block's registry defaults; optional property controls then edit that selected state. Invalid choices do not replace the previous valid choice. None is not stored as air, an item, another placeholder, or a destructive deletion from the logical world.

Use a neutral checker pattern/outline for unassigned cubes so they cannot be mistaken for imported Minecraft assets, with stable per-ID visual accents where useful. Pattern and readable labels must convey the state without depending on color alone. The helper cube/icon needs no Minecraft assets. Keep full ID identity available in the pane and reference/row accessible descriptions; avoid filling the viewport with per-cell text labels. Unassigned is a usable initial state, not a validation error or a setup-blocking prompt.

The docked pane lists IDs used anywhere in the current valid guide, not only the selected step. Provide block search, icons, chosen-state properties, Unassigned/None distinctions, and per-ID/all reset to unassigned. Reset all clears the current workspace's choices, including cached inactive IDs. No per-cell selection/painting or source rewriting is added. Reuse light-theme tokens and existing pane conventions; expose View → Placeholders with a visible Alt+4 shortcut, honoring existing dialog/keyboard precedence. An empty guide or no valid preview gets a clear empty state.

Per-step rows retain separate authored IDs and operation signs. Concrete rows use `Roof → Stone [icon] ×12`; None uses `Roof → None ×12`; unassigned uses `Roof → Unassigned [placeholder icon] ×12`. Keep quantity beside the label/icon and icons after their associated text. None's quantity counts logical operations, with no material requirement; do not relabel it Skipped. Guide and step change totals remain authored counts. The future resources summary may aggregate resolved material requirements separately; it is not introduced here.

Known prose references use the same readable placeholder-to-choice structure without a quantity, across guide/step titles, descriptions, and fold labels. Icons may use the normal material-type icon while the pane/state labels expose chosen properties. These tokens remain ordinary inert material references, not nested interactive controls. A reference-only unknown ID gets the existing readable warning/fallback treatment, never a new configuration entry. Ordinary `[stone]` rendering is unaffected.

Refresh cumulative geometry, overlays/ghosts, exposed-face culling, thumbnails, rows, and reference labels/icons together after a valid reader change. None contributes no visual block in any of these paths; unassigned contributes its helper cube. A logical replacement resolving to the same concrete block still has distinct authored remove/add operations. Respect slices and the existing step-change H toggle. Frame build/thumbnail bounds use resolved visible geometry; stable slice-control extents use authored all-guide coordinates. An all-None view behaves as an empty visible build without deleting its guide/steps. Coordinate-reference region outlines can target these empty cells; they do not regain a block highlight for None. Keep camera/projection/step/slices and any active coordinate target during a mapping change; never auto-reframe it.

## Workspace, stale source, and recovery

Keep choices separate from raw source, file identity, and source dirty state. Saving, Save As, downloading, migrating, or sharing source retains authored placeholder IDs and does not bake reader state. A newly accepted file/shared/remote import starts a fresh workspace choice cache, even when filenames or placeholder names happen to match a previous guide. A canceled/invalid candidate preserves the existing cache with the active workspace. Recovering the current browser draft restores its own choices; source editing and Save As remain in that workspace.

Draft recovery belongs to the tab, including source, last-valid source, file/dirty
identity, selected source step, and choices. Other tabs and duplicated tabs must
not overwrite that recovery record. Fresh-tab recovery may use the last-guide
snapshot; existing tabs prefer their own records. Assets and general interface
preferences remain shared browser settings.

Retain choices by exact ID during edits. Hide inactive IDs from the current pane but keep their cached choices for undo/reintroduction until workspace reset. Renames/new IDs start unassigned, without heuristic transfer. A temporary invalid draft does not erase the cache or rebuild a partially valid world. While stale, controls configure only the last valid preview and say so; errors remain visible, and coordinate-reference actions remain disabled per their own contract. With no valid preview, keep the cache but present no configurable geometry.

Revalidate recovered concrete states against the pinned registry and normalize valid defaults. Reset malformed/invalid entries individually to unassigned, keeping valid choices and reporting one grouped notice. Do not infer settings from another guide's name or global ID reuse. If local persistence is unavailable, keep in-memory choices usable and explain that recovery cannot retain them; never fail the source or switch mappings silently.

Reader changes must not race newer source/guide/mapping revisions. Cache or revision-key thumbnails/icons/resolved scenes so an older asynchronous icon/mesh result cannot restore a previous choice after a newer one. A pending import uses its own logical validation; it does not inherit local substitutions before acceptance. Failed new asset/model rendering follows the existing rendering-fallback contract without converting a syntactically valid mapping into a different block or None.

## CLI, editor, migration, and AI authoring

Shared Rust validation recognizes logical placeholders independently of local Minecraft assets or reader configuration. CLI validate accepts valid unresolved guides; CLI snapshots retain authored placeholder IDs with empty properties and logical occupancy. Invalid source properties/overlaps/removals yield the same useful diagnostics and grouped coordinate behavior as browser validation. Initial CLI/file export has no substitution flags or mapped/baked output.

Editor completion offers used placeholder IDs alongside concrete blocks and a `placeholder:<name>` authoring snippet. Prose reference completion offers known used IDs, with placeholder/current replacement icons and readable labels. Do not offer source properties for placeholder commands. Keep symbols sourced from commands and context, with clear diagnostics for malformed names/property lists rather than generic unknown-Minecraft-block errors.

Ship this in format 2 with the already approved single valid-version-1 migration, LF policy, notices, and manual saving. Validate legacy source under its original registry rules before migration: a version-1 build command containing `placeholder:roof` is invalid and must not become valid merely by changing its header. A valid version-1 unknown prose reference `[placeholder:roof]` remains an unknown reference after migration because no valid legacy command declares that ID; no additional placeholder escape or default mapping is inserted. Coordinate escapes still follow their separate migration contract.

Update the portable AI skill/format reference with multiple-ID examples, property-free source, independent reader states, None occupancy/removal rules, overlap/budget behavior, logical CLI output, local-only mapping state, and the absence of baked sharing/export. Agents must validate authored source; reader substitutions are not a way to repair source conflicts or bypass approved limits. Mod/entity simulation, source defaults/declarations, per-instance overrides, mapping synchronization, baked exports, and the separate resources summary remain outside this initial feature.

## Acceptance scenarios

Required checks to implement; none are claimed passing feature tests yet:

1. The example parses and replays forward/backward with two independent IDs, property-free states, ranges, and concrete replacement. CLI snapshots preserve identity under unassigned/concrete/None browser choices. Unknown/empty/malformed IDs and source property lists produce useful source diagnostics.
2. One-ID duplicates coalesce/warn, while different IDs or literal-versus-placeholder additions conflict regardless of matching concrete choices. None preserves occupied-cell/add/remove rules. Raw visits still count before coalescing and require the approved budget flow when exceeded.
3. Eligible registry states normalize defaults; invalid IDs/properties, air variants, items, and recursive choices are rejected without replacing the prior mapping. Changing block types resets defaults. Different orientations use distinct IDs.
4. Verify all three row/reference states, uniform None formatting, separate rows when IDs map to the same block, icons after text, nearby quantities, title/description/fold updates, and unknown reference-only warnings. Discovery spans later steps and excludes comments/escaped prose.
5. Geometry, culling, added/removed/replacement overlays, thumbnails, slices, bounds, all-None builds, coordinate targets, and missing-assets helpers follow the visibility rules. Mapping changes preserve view/step/selection and authored source/dirty state. H affects step overlays independently of reader choices.
6. Pane/Alt+4, search, full ID accessibility, property controls, resets, empty/stale states, keyboard navigation, and light-theme contrast work without viewport block editing or a blocking initial setup.
7. Edits, renames, undo/reintroduction, temporary errors, draft recovery, per-entry invalid recovery, persistence denial, new accepted file/URL imports, canceled candidates, and same-named unrelated guides maintain the workspace/cache boundaries. Late work cannot overwrite newer mappings.
8. Legacy validation/migration, LF notices, source saves/downloads, embedded/remote sharing, and AI authoring examples preserve logical placeholders and exclude reader choices. Existing ordinary Minecraft guides, concrete properties/guards, and material references retain their behavior.

## Confirmation

The user confirmed the complete contract at Q110 on 2026-12-06. No feature implementation or portable-skill update has started. All five prioritized feature contracts are now approved. The separate resources summary and editor step-number hints still await prioritization/specification.

## Source findings before v2 implementation

Historical interview evidence below describes the baseline before these changes. Current delivery and verification are tracked in the roadmap and VERIFICATION.md.

A read-only repository check establishes that `placeholder:roof` fits the existing identifier lexer, but the pinned registry currently rejects it as an unknown build block. Current replay validates removals and occupancy by authored block identity/state. Q97 confirms retaining that identity independently of concrete/None rendering; the current code has no such resolution layer yet.

- Current blocks contain one ID/property map, with no logical-versus-resolved distinction. Registry defaults normalize additions; explicit removal properties guard the pre-step world. Air is explicitly excluded from build commands.
- Geometry, addition/removal overlays, thumbnails, and material grouping currently consume the same block states. Per-step/guide change counts are authored operations; they are not a build-wide resources calculation. None therefore needs explicit presentation/count/bounds rules rather than an early deletion from the world.
- `[placeholder:roof]` already parses as an unknown material reference and warns. Text tokens/icons are currently static registry-based values. Icon caches key on assets/kind/ID and do not accept state properties. Configurable placeholders are distinct from the existing generic unknown-icon fallback.
- IndexedDB has generic keyed storage and one current draft, but no mapping state or per-guide identity. Compilation failure preserves the previous engine; successful compilation replaces it. Substitution changes need coordinated refresh of renderer/text/materials/thumbnails while preserving logical replay. Raw source is currently saved directly.

Sources: [parser](../../crates/mcguide-core/src/parser.rs), [registry](../../crates/mcguide-core/src/registry.rs), [compiler](../../crates/mcguide-core/src/compile.rs), [domain model](../../crates/mcguide-core/src/model.rs), [ECS replay](../../crates/mcguide-engine/src/lib.rs), [text/icons](../../web/src/assets.ts), [rendering](../../web/src/viewport.ts), [UI/material rows/draft](../../web/src/main.ts), [storage](../../web/src/storage.ts). These are read-only source findings; no placeholder feature code or runtime checks exist yet.
