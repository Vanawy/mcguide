# MCGuide format 2

This reference describes the shared Rust validator and browser format. New guides use `mcguide 2`; older guides remain readable under their original version-1 rules before migration. The supported game target is Minecraft Java 26.3.

## Document and steps

A `.mcguide` file is UTF-8 text. The first nonblank, noncomment line is `mcguide 2`. A leading BOM is accepted. Metadata belongs before the first step:

```text
mcguide 2
minecraft: 26.3
name: bridge
title: A bridge of [stone]

begin
title: Foundation
description:
Fill @0,0,0..4,0,2 with [stone].
+ stone @ 0,0,0..4,0,2
end
```

`minecraft:` is required. Optional `name:` is a unique, nonempty plain-text filename suggestion: `name: bridge` suggests `bridge.mcguide`. It is independent of the optional display `title:`. Unknown/duplicate fields are errors. Values are trimmed line remainders; quotation marks are ordinary text. The browser sanitizes filename suggestions without rewriting source or changing an existing Save target. Without a usable name, it uses the same guide's local filename or `unnamed.mcguide` for a new import.

`begin` and `end` occupy their own lines and do not nest. At least one step is required. Step numbers are inferred from source order; never write badge text such as `#step1` after `begin`. The editor displays these labels without including them in the file.

Inside a step, optional `title:` and `exclude-materials:` precede optional `description:`. Its same-line remainder starts description text. Ordinary following lines remain description until `end`; change lines and whole-line `#` comments are excluded. Blank description lines retain paragraph boundaries. Once description starts, apparent fields such as `name: example` or `title: reminder` are prose. A step may be instruction-only or empty. Comments start with `#` after optional indentation; inline `#` is ordinary content.

Escape an otherwise reserved description line with one leading backslash:

```text
description:
\# Visible comment-like prose.
\+ Visible plus sign.
\end
end
```

The viewer removes that structural escape. Other backslashes remain literal except coordinate-reference escapes below. Text is displayed as text; HTML, scripts, external images, and executable commands are not supported.

## Already-available materials

Optional step-level `exclude-materials: true` or `false` defaults to false. Use
exactly one field before `description:`; other values and duplicates are errors.
The field applies only to its own step and requires format 2. After description
starts, an apparent `exclude-materials:` line is ordinary prose.

```text
begin
title: Existing foundation
exclude-materials: true
+ stone @ 0,0,0..4,0,2
end
```

Excluded additions represent blocks the builder already has. Replay, conflicts,
highlights, previews, and authored instruction quantities are unchanged. Resources
reuses stock released by removals before obtaining more; excluded steps supply
only shortfalls. Supply becomes available when the step is reached, never reducing
earlier needs. Repeated excluded placements reuse stock rather than multiply it.
Instruction-only and removal-only excluded steps introduce no stock.

## Changes and coordinate ranges

```text
+ stone @ 0,0,0..4,0,2; -1,0,0
+ oak_log[axis=x] @ 1,1,0
- oak_log @ 1,1,0
```

Each change is `+` or `-`, a canonical block ID, optional `[key=value,...]`, `@`, and semicolon-separated points/ranges. A final semicolon is allowed. Whitespace around command separators is accepted. A point has three signed decimal integers in the inclusive i32 interval −2147483648…2147483647. X is east, Y up, Z south; origin is always `(0,0,0)` and negative positions are valid.

A range `x,y,z..x,y,z` fills the inclusive 3D cuboid between unordered corners. Equal axes form a layer/line; entirely identical corners select one cell and warn. Points and ranges may be mixed on either operation. Source stays compact; validation never rewrites ranges into lists.

An omitted namespace means `minecraft`. Build commands require registry block IDs: prose `[redstone]` is an item reference, while a wire placement uses `redstone_wire`. Air is empty space, not a placement; remove an existing block instead. Resource packs change appearance, not valid IDs/properties. Additions normalize omitted properties to pinned registry defaults, with the wire exception below. Specify other blocks' required orientation explicitly. The viewer does not run ticks, circuit-power simulation, fluid updates, or general placement physics.

For `redstone_wire`, prefer omitted `north/east/south/west` properties. The viewer computes those connections from the full step, before slices and after reader placeholder choices, using Java 26.3 static block-support/connection rules. For example, `+ redstone_wire @ 0,1,0..4,1,0` lays a line without listing per-cell connections. Neighbor additions/removals refresh its shape; removed ghosts use the preceding step's neighbors. Explicit directional values override inference. An isolated automatic wire is a cross; specify all four directions as `none` for an intentional dot. `power` remains explicit/default 0 and never propagates through a circuit. Automatic directions remain omitted in logical snapshots so reverse replay retains their intent; removal guards can test their resolved pre-step values. Animated block-entity support shapes are outside this static inference.

## Transactional replay and conflicts

The guide starts empty. For each step:

1. Normalize additions and coalesce same-operation overlaps. Matching normalized added states warn and count once; different IDs/states error. Compatible overlapping removals warn and combine all specified property guards; contradictory guards error.
2. Check removals against the world immediately before the step. The ID and every explicit property guard must match. Prefer ID-only removals; orientation is optional. Exact removed states are captured for ghosts and backward replay.
3. Evaluate additions after removals, regardless of textual order. Every addition must target an empty position; an occupied add errors even for the same block/state.
4. Commit the step atomically. Errors reject the complete candidate guide; dependent later steps are not claimed validated. The browser retains its previous valid preview while an edited source is invalid/pending.

A removal plus addition at one coordinate is an explicit replacement, in either source order. Material totals and snapshots count coalesced cells. Grouped diagnostics provide affected counts, up to three deterministic positions, and useful source spans; at most 100 groups plus a summary are returned.

## Expansion budget and approval

Default budget: **100,000 raw coordinate visits across the complete guide**, including additions, removals, repeated points, and overlaps before coalescing. A checked volume preflight runs before expansion. Optional top-level `requested-budget: N` is a positive decimal integer request, not permission.

The browser provides source inspection and a session-only Raise limit action; an oversized opened guide with a request invites review. Editing does not repeatedly prompt. Opening another guide or reloading resets permission. CLI validation/migration remain noninteractive and require explicit `--budget N` for an override.

AI tools must obtain user approval before increasing the limit. Reuse an already approved limit for the same guide/session; neither metadata nor a need to make validation pass grants approval.

## Reader-configurable placeholders

```text
begin
title: Choose [placeholder:roof]
description:
Cover @0,2,0..4,2,2 with [placeholder:roof].
+ placeholder:roof @ 0,2,0..4,2,2
end
```

`placeholder:<name>` is a special logical block ID. Names use lowercase letters, digits, `_`, `.`, `/`, or `-`, and must be nonempty. Use distinct IDs when parts may need different materials or orientations; declarations are unnecessary. Placeholder commands are property-free. Removing one must name its authored placeholder ID, even after the reader chooses a concrete block.

Readers independently choose Unassigned, None, or a full valid non-air block state for each ID. These choices affect the entire guide, scenes, thumbnails, icons, and resource counts; source identity, occupancy, removal conflicts, and budget remain logical. None hides geometry while retaining occupancy. Choices stay in the local workspace and are excluded from saves/share links. Unknown reference-only placeholders warn and do not create configurable entries.

## Instructions, icons, and coordinate targets

Material references `[id]` work in document/step titles and descriptions. Bare IDs imply `minecraft`; resolution prefers items, then blocks. `[redstone]` renders `Redstone` followed by its icon. `[placeholder:roof]` follows the reader's current choice. Unknown references warn with a readable fallback; unknown build-command IDs error. Property lists belong in commands, not material references.

**Descriptions only** support clickable `@x,y,z` and `@x,y,z..x,y,z` with no internal spaces. Corners/ranges follow command rules. Precede with whitespace, an opening quote/bracket, or start of text. Ordinary sentence punctuation stays outside the action. Numeric malformed candidates, trailing garbage, dangling `..`, and out-of-range values are errors; unrelated mentions, email addresses, and URLs stay literal.

Prefix a numeric candidate with `\` to display it literally: `\@1,2,3`. Exactly one backslash is consumed, so `\\@1,2,3` displays one backslash and the literal coordinates. This also escapes malformed numeric candidates. Coordinate actions highlight cells/empty regions independently of change overlays, keep the camera until Frame reference is chosen, and respect slices. They are disabled when current source is invalid/pending.

The Resources summary reports additional block-cell requirements, not inventory/crafting/stack amounts. Include temporary counts all additional stock needed chronologically, assuming removed blocks can be reused. Disabling it credits actual already-available supply against final live counts, regardless of which cells survive. Without excluded additions these are the original peak/final counts. Pool by resolved block ID, ignoring properties; None contributes nothing. Unassigned requirements or stock that may affect reuse mark totals incomplete; zero-cost unassigned supplies appear separately and are included in Copy list.

## Version 1 and migration

Version 1 accepts explicit points, retains duplicate-operation errors, and treats description coordinates as literal prose. New metadata, ranges, and placeholders require format 2. Validate old source under its original rules first; invalid old source cannot be migrated.

The shared migration changes the header, inserts targeted coordinate escapes to preserve formerly literal description text (including existing backslashes/malformed candidates), and normalizes CRLF to LF. It preserves unrelated characters, comments, formatting, BOM, and final-newline presence; it does not compact positions, insert metadata, change game versions, or save automatically. The browser migrates valid old files/recovered drafts in memory with notice and unsaved state; corrected old drafts have an explicit Migrate action.

```sh
mcguide validate build.mcguide --json
mcguide migrate old.mcguide > migrated.mcguide
# Only with user-approved permission for this guide/session:
mcguide validate large.mcguide --budget 200000 --json
```

Migration writes source to stdout, notices/diagnostics to stderr, and never modifies its input. Use a different output path. Invalid migration exits 1 with no converted source. Current-version migration only normalizes line endings. Viewer input/editing/saves use LF; draft recovery is separate from saving a file.

Share links contain a source snapshot, excluding assets and reader choices. Embedded links decode locally; external HTTPS file links require explicit Load and CORS. Anyone with a link can read its text; encoding is not encryption. A link does not grant budget permission.
