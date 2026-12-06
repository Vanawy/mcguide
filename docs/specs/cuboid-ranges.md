# Cuboid ranges and format-2 migration

Status: approved by the user at Q32 on 2026-12-06, following interview decisions Q1–Q31. Implemented in format 2, with version-1 compatibility and shared migration. See [VERIFICATION.md](../../VERIFICATION.md) for checked behavior and browser gaps.

## Scope

Add compact cuboid expressions to block commands, user-approved expansion budgets, and migration from valid version-1 guides. Preserve the existing local-file, source-editing, validation, ECS replay, and Minecraft Java 26.3 contracts.

The other approved v2 contracts cover the origin marker, coordinate references, sharing, placeholders, resource summary, editor hints, and instruction-row refinement. Their implementation is tracked together in the roadmap.

## Format and geometry

New guides use `mcguide 2`. Existing version-1 explicit-position commands remain valid syntax in version 2.

```mcguide
mcguide 2
minecraft: 26.3
requested-budget: 250000
title: Example
begin
+ stone @ 0,0,0..2,1,0; 5,0,5; 8,0,0..9,1,1
- oak_log @ 10,0,0..10,2,0
end
```

This syntax example is not a standalone valid replay fixture: a removal still requires matching blocks in the pre-step world.

- A command entry is either an existing `x,y,z` position or `x,y,z..x,y,z` cuboid. Semicolons separate any mixture of points and ranges; the existing optional trailing semicolon remains supported.
- Include both corner blocks. For each axis, use the lower and higher endpoint independently; corner order does not matter. Negative coordinates remain supported.
- Equal endpoints on one or two axes produce ordinary layers or lines. If both complete corners are identical, the range covers one block and produces a nonfatal warning.
- Apply the command's block ID and properties across its entire volume. Both `+` and `-` accept ranges.
- Preserve the existing signed 32-bit coordinate domain. Do not introduce Minecraft world-height or absolute-world-coordinate restrictions.
- Allow surrounding whitespace around coordinates, commas, `..`, and semicolons. Expressions remain on the existing single command line. Missing endpoints, extra separators, noninteger coordinates, and out-of-range integers are errors.
- Ranges apply to command coordinates only. Description/title references retain their current meaning; clickable coordinate references are a later feature.
- Keep authored expressions, corner order, spacing, comments, and grouping in saved source. Runtime expansion never rewrites them into explicit coordinate lists or automatically compacts existing lists.

## Validation and overlaps

Maintain transactional validation and the last-valid-preview behavior. A warning does not invalidate a guide; an error prevents committing a new valid guide/world. Do not apply a partial failing step.

### Additions

Normalize omitted properties using the pinned registry before comparing block states. Within the same step, overlapping additions of the same normalized state coalesce into one effective addition and produce a warning. A different ID or conflicting normalized properties at the same coordinate is an error.

Adding onto a pre-step occupied coordinate remains an error unless that coordinate is explicitly removed in the same step, including when the existing block has the same ID/state. The overlap warning does not make additions idempotent across steps.

### Removals

Every targeted coordinate must exist in the pre-step world, match the block ID, and satisfy every explicitly authored property guard. Unspecified removal properties remain unconstrained; orientation is not mandatory. A mismatch invalidates the step.

Overlapping removals with the same ID and compatible explicit guards coalesce into one effective removal with a warning. Preserve all guards; conflicting values for the same property or different IDs at the same coordinate are errors. Keep the actual removed state for ghosts and reverse replay.

### Replacements and counts

A removal and an addition at the same coordinate are a replacement, including different block IDs, regardless of textual order. Same-operation warning rules do not prohibit these replacements.

Coalesced overlaps count once in material totals, snapshots, highlighting, and effective step changes. Their authored occurrences still count separately toward the expansion budget.

### Diagnostics

Group repeated problems by source entry and problem kind. Include the affected-position count and up to three deterministic example coordinates. Identify the responsible point/range source entry with useful line/column information.

Show at most 100 diagnostic groups, with a summary of additional detected groups. Do not imply that later dependent steps were validated when validation stopped at a failed step. Retain the existing readable diagnostics and machine-readable CLI path.

## Expansion budget and requests

The initial budget is **100,000 expanded block operations for the complete guide**. This is a product policy, not a browser/GPU performance guarantee.

Before expanding block data, calculate each cuboid's inclusive volume and sum all authored position visits across all steps. Count additions and removals, repeated points, and overlaps before coalescing. Apply the same accounting to explicit positions and ranges. Calculate exactly with checked arithmetic; never wrap or round an excessive count into an allowed value. Unsupported numeric inputs fail with a clear diagnostic.

For example, adding ten positions and later replacing all ten costs thirty operations: ten original additions, ten removals, and ten replacement additions. The final live build still contains only ten blocks.

### Authored request

An optional, unique, top-level `requested-budget: N` field before the first step requests permission for a higher maximum. `N` is a positive decimal integer. Invalid or duplicate fields produce diagnostics. The field never grants permission by itself, and approval does not rewrite it.

Use the actual computed operation count as the truth, even when the author's estimate differs. Let `A` be actual work, `L` the currently approved limit, and `R` an optional authored request:

| Condition                            | Behavior                                                                                                                                                              |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `A <= L`, regardless of a higher `R` | Continue under `L`; do not prompt or raise the limit.                                                                                                                 |
| `A > L`, request exists and `R >= A` | Offer explicit approval for `R`, clearly showing actual work and requested headroom.                                                                                  |
| `A > L`, request exists and `R < A`  | Warn that the request is too small and offer explicit approval for `A`; leave the authored request unchanged.                                                         |
| `A > L`, no request field            | Show a budget diagnostic. Source inspection and a manually initiated Raise limit action remain available, including for version-1 files. Do not automatically prompt. |

An underestimated authored request produces a warning. When actual work already fits the approved limit, no approval prompt is needed; the request does not lower that limit or grant a higher one.

### Prompt and inspection

On opening an oversized guide with a request, present the budget approval prompt. It shows the current limit, actual work, authored request when present, and proposed new limit. View source opens a read-only preview before the decision. Source inspection must not expand the build or mutate the active engine.

Declining leaves the current workspace and its budget approval unchanged. New candidate files start against the default budget; a canceled candidate does not reset the still-active guide's approval.

During editing, show a budget diagnostic with Raise limit instead of repeated modal interruptions. Keep the source edits and last valid preview. The action opens the approval prompt.

Approval applies to the current guide for the current session, up to the displayed approved limit. Another accepted guide or a reload returns to the default. Edits exceeding the approved limit need fresh approval. Persisting draft text or an authored request never persists permission to exceed the budget.

### CLI and AI tools

CLI validation, snapshots, and migration reject over-budget work unless the caller supplies an explicit budget override. A guide's request is information, not CLI approval. Keep the existing default behavior noninteractive and report useful counts/diagnostics.

The portable AI skill must document range syntax, requests, validation, migration, and override usage. Agents must obtain the user's approval before increasing the limit; an already approved limit for the same guide/session does not require repeated permission. Do not treat metadata or the desire to pass validation as approval.

## Version compatibility and migration

New shipped examples and authoring guidance target format 2. Continue recognizing version 1 so that it can be validated under its own rules before migration. In particular, version-1 duplicate operations remain invalid even where version 2 would coalesce them with a warning. Unknown or newer versions receive explicit unsupported-version diagnostics.

For a valid version-1 file, migration updates the version header to 2. Q42 and Q45 subsequently amend the original header-only rule: the unshipped format features share this release, and migration must also insert targeted escapes where new coordinate-reference markup would reinterpret formerly literal description text. Q60–Q61 settle the exact escaping and literal-preservation rules in [the coordinate-reference specification](coordinate-references.md), including already escaped and malformed numeric candidates. Q77 subsequently chooses LF throughout the viewer and CLI migration output: normalize CRLF to LF while preserving all unrelated source, comments, other formatting, BOM, and final-newline presence. Notify and mark viewer normalization unsaved; never write a file automatically. Do not convert position lists to ranges, insert a budget request, reorder commands, or change Minecraft versions as part of migration.

### Viewer

- Automatically migrate valid older files on opening and valid older-format browser drafts during recovery. Notify the user, mark the migrated copy unsaved, and retain the original save baseline.
- Never automatically write the migrated `.mcguide` file. Explicit Save/Save As remains necessary. Browser recovery of unsaved text stays enabled and is distinct from a file save.
- If an older file is invalid, keep its version and source unchanged apart from Q77's explicit LF normalization at viewer ingress. Show its validation diagnostics and a migration-needed warning; normalization is not migration and never makes invalid source eligible for migration by itself.
- Once corrections make that older source valid, offer an explicit Migrate action. Do not change the header automatically while the user is editing.
- For a legacy guide exceeding the default budget, retain source inspection and manual limit approval before expensive validation. An override does not excuse invalid source or permit partial migration.
- Keep existing source folding, syntax coloring, material/property completion, diagnostics, and undo/editing workflows usable with format 2. Teach syntax coloring about `..` and authoring guidance about the new header field. A new graphical editing workflow is out of scope.

### CLI

Expose an explicit migration command using the same Rust rules as the viewer. Validate the existing format before conversion. Valid migration writes converted source to stdout without changing the input file; notices and diagnostics belong outside the source stream. Q77 explicitly requires LF output; do not otherwise append or normalize source text as a side effect of output.

Invalid input produces diagnostics and a failing exit status without a migrated source result. An already-current valid document needs no format transformation; emit its text with LF normalization only. CLI validation remains read-only. Document migration and version-specific validation in the AI authoring skill and examples.

## Acceptance examples

1. `0,0,0..2,1,0` targets six positions. Reversing either or all axes produces the same set. A layer/line is valid; completely identical corners target one position with a warning.
2. Mixed points and ranges expand to the expected positions while their original source stays compact. Arithmetic rejects unsupported values before dangerous expansion.
3. Matching normalized additions overlapping a point/range coalesce with a warning. Conflicting IDs/states error. Compatible removal guards all apply; missing or mismatched removals invalidate the entire step. Replacements work in either textual order, and reverse replay restores exact states.
4. A 100,000-operation guide fits the default budget. A 100,001-operation guide needs approval. Raw overlapping visits and repeated replacements count; material totals use coalesced effective changes.
5. A request of 150,000 for 200,000 actual operations warns and proposes 200,000. A request of 250,000 for 80,000 actual operations does not prompt or raise the default. A request of 250,000 for 150,000 actual operations can receive a 250,000 session limit. Decline preserves the active workspace.
6. A guide without a request has manual source review/override available. Editing across a limit produces a diagnostic/action; approval never writes the file. A new guide/reload resets permission, while unsaved draft text remains recoverable.
7. A valid version-1 file migrates with only the header, necessary literal-preserving coordinate-reference escapes, and LF normalization changed, with a visible unsaved notice. An invalid version-1 file retains its header and source apart from viewer LF normalization, including cases version 2 would accept. After correction, manual migration becomes available. Check LF/CRLF input, LF output, preserved comments/spacing/BOM, and final-newline presence.
8. Browser draft recovery and CLI migration follow the same validation rules. CLI requests never auto-authorize an override; successful CLI migration preserves exact source outside the version header, necessary targeted escapes, and LF normalization, and leaves the input file untouched. Invalid CLI migration produces no transformed source.
9. Large invalid cuboids produce grouped counts/sample coordinates and a capped diagnostic list. No partially validated world is committed, and the last valid preview follows the existing stale-preview rules.

## Evidence and implementation limits

The parser retains compact regions; compilation expands approved visits into individual logical blocks. ECS deltas and snapshots retain per-block states. Compact source does not imply compact runtime data. Budget approval does not promise that rendering will be fast or fit every device.

Sources: [parser](../../crates/mcguide-core/src/parser.rs), [compiler](../../crates/mcguide-core/src/compile.rs), [domain model](../../crates/mcguide-core/src/model.rs), [ECS replay](../../crates/mcguide-engine/src/lib.rs), [WASM adapter](../../crates/mcguide-wasm/src/lib.rs), [current format reference](../../.agents/skills/mcguide/references/format.md).

### Resource probe

A read-only experiment on 2026-12-06 used the existing production WASM in fresh Node processes, with generated explicit-position stone guides. No browser or renderer was involved. These are single-run whole-process measurements, not guaranteed limits or browser-memory predictions.

| Expanded positions / steps | Source bytes | Load and serialize | Select final snapshot | Sampled peak RSS |
| -------------------------- | -----------: | -----------------: | --------------------: | ---------------: |
| 10,000 / 50                |       79,753 |            39.8 ms |               18.7 ms |           90 MiB |
| 100,000 / 500              |      797,053 |           166.7 ms |              121.9 ms |          250 MiB |
| 250,000 / 1,250            |    2,142,553 |           393.6 ms |              313.0 ms |          431 MiB |
| 100,000 / 1                |      780,087 |           180.0 ms |              219.8 ms |          380 MiB |

The probe stopped below 450 MiB and did not attempt 500,000 positions. Retained compiled data and repeated snapshots contribute to these peaks. A single large step also produces large selected-step deltas and material position lists. Repeated replacements can accumulate many operations while the final live-block count stays small.

Approved accounting: check inclusive volumes before allocation and count authored position visits for both additions and removals over the complete document, before overlap coalescing. The same accounting covers explicit positions and ranges. Per-step changes and peak live blocks are useful secondary measurements. Actual browser/GPU thresholds remain unmeasured.

## Confirmation

The user confirmed shared understanding at Q32 on 2026-12-06. No new feature code, format-reference migration, or AI-skill update has been implemented yet. The next interview covers build origin and its marker.
