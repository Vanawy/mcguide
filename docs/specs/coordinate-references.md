# Clickable coordinate references

Status: approved by the user at Q62 on 2026-12-06, including the stale-preview rule below, following decisions Q42–Q61. Implemented in v2; automated coverage and remaining browser checks are recorded in [VERIFICATION.md](../../VERIFICATION.md).

## Requested outcome

Descriptions can mention individual block coordinates and ranges of blocks, with an associated button/action that highlights them in the viewport. Keep existing material-name/icon references intact.

## Inherited decisions

- Coordinates remain literal and use the fixed `(0,0,0)` origin with negative coordinates supported; no rebasing or world-placement offset.
- Cuboid command ranges use inclusive, unordered corners. The coordinate-expression grammar can be reused rather than introducing conflicting range conventions.
- This feature is separate from changing build state and from the existing additions/removal-ghost overlay.

## Accepted decisions (Q42–Q61)

- **Q42 — Release:** currently unshipped file-format additions being specified share the planned format-2 release and one version-1-to-2 migration. This resolves the earlier deferred Q35. Each feature still needs its own completed specification before implementation.
- **Q43 — Syntax:** use bare `@x,y,z` for a point and `@x,y,z..x,y,z` for an inclusive cuboid with unordered corners. No surrounding brackets. Existing `[stone]` material references retain their meaning.
- **Q44 — Locations:** recognize coordinate-reference actions only in step descriptions. Guide titles, step titles, step cards, and folded labels keep their current behavior. Actions appear in the selected step's instructions.
- **Q45 — Compatibility:** migration preserves the literal meaning of version-1 descriptions using targeted escapes where necessary. This explicitly amends the earlier header-only migration guarantee; unrelated text, comments, formatting, and line endings stay unchanged.
- **Q46 — Literal text:** `\@1,2,3` displays literal `@1,2,3` without an action. Migration inserts escapes where needed; unrelated backslashes remain unchanged. Q61 settles preservation of pre-existing backslashes.
- **Q47 — Boundaries:** references contain no internal whitespace. A reference begins at text start or after whitespace/opening punctuation, rather than inside another word, email, or URL. Sentence punctuation may follow, as in `Inspect @1,2,3.`. Q60 settles exact token and punctuation rules below.
- **Q48 — Targets:** references may target empty cells or regions. Show the region outline and highlight occupied blocks in the selected step's cumulative post-step state. Removed-block ghosts are excluded from the reference target.
- **Q49 — Selection:** only one reference is active. Selecting another replaces it; selecting the active reference again clears it. Escape outside text editing or changing steps also clears it.
- **Q50 — Validation:** malformed coordinate references, such as `@1,2` or `@1,2,3..`, are validation errors located at the complete offending token. Do not activate a valid prefix of a malformed reference. Ordinary `@mentions` remain plain text.
- **Q51 — Camera:** selecting a reference highlights it without moving the camera. Provide a separate Frame reference action to bring the target into view.
- **Q52 — Slices:** selecting or framing a reference does not change current slices. Block highlights respect slices. Portions of the region outline clipped by slices appear dimmed; show an Outside current slices notice when the target is entirely excluded.
- **Q53 — Appearance:** use amber outlines with transparent interiors, visible through build geometry. Reference highlighting is independent of the H step-change toggle and distinct from the blue origin marker and green/red step changes.
- **Q54 — Large regions:** retain reference bounds without expanding all empty cells. References contribute no blocks, materials, or construction-operation budget usage. Existing occupied blocks may be tested against the bounds; a large referenced volume is not itself a large allocation.
- **Q55 — Editing lifecycle:** clear the active reference on any source-text change or when another guide loads. Camera movement, slice changes, and H preserve the selection. Clearing a reference removes its helper and selected action state without moving the camera.
- **Q56 — Action presentation:** render coordinates as a compact inline button with a small crosshair icon after the text, a visible selected state, and keyboard support. Show a separate Frame reference action beside it only while selected; its compact visible label is “Frame,” with the full action and coordinates in its accessible name. Keep the coordinate text readable rather than using an icon-only trigger.
- **Q57 — Editor support:** add coordinate syntax coloring and point/range completion snippets with editable coordinate fields, inside descriptions only. Do not guess coordinates or introduce viewport-based source editing.
- **Q58 — Other views:** exclude reference helpers from thumbnails, build bounds, and Frame build. Frame reference alone frames the selected region, including empty cells.
- **Q59 — Identical corners:** a reference such as `@1,2,3..1,2,3` targets one cell and produces a nonfatal warning, consistent with command ranges. Ordinary lines/layers with only some equal axis bounds do not warn.
- **Q60 — Strict parsing:** apply the complete lexical rules and examples below, including numeric candidate detection, literal mentions/emails/URLs, and rejection of malformed suffixes rather than activating a valid prefix.
- **Q61 — Escape compatibility:** consume exactly one adjacent backslash when suppressing a coordinate candidate; migration adds one to preserve old literal display, including pre-existing backslashes and malformed numeric candidates. Unrelated backslashes remain unchanged.

Example of accepted syntax:

```text
Place [stone] at @1,2,3.
Inspect @0,0,0..4,2,4.
```

## Stale-preview interaction — approved at Q62

Disable coordinate selection and Frame reference whenever the current source has not yet passed validation, including during pending validation or while showing the previous valid preview after an error. Re-enable them only when the current source and validated preview match. Existing last-valid-preview behavior otherwise remains unchanged. This complements Q55's immediate selection clearing and prevents users from reactivating stale instruction targets.

## Lexical rules — accepted at Q60

- Start a candidate at `@` immediately followed by an optional ASCII `+`/`-` and an ASCII digit. Ordinary `@mentions` and a standalone `@` remain text. A numeric candidate such as `@123` is incomplete and errors rather than being treated as an ordinary mention.
- The left boundary is text start, Unicode whitespace, or one of `(`, `[`, `{`, ASCII single/double quotation marks, or the opening quotation marks `‘` and `“`. Do not recognize candidates embedded in words, emails, or URL tokens, including URL query text. Quoted prose may contain references; quoting alone is not an escape.
- A coordinate is an optional ASCII sign followed by one or more ASCII decimal digits, within the existing signed 32-bit domain. A point has exactly three comma-separated coordinates. A cuboid has exactly two points separated by `..`. No internal whitespace or semicolon-separated target lists are allowed within a reference.
- A candidate extends until whitespace, a bracket, a quotation mark, or `!`, `?`, `;`, or `:`. Commas and periods are retained while validating the complete candidate. Permit a complete point/range followed by a sentence-ending period, a prose comma, or one of each; these punctuation characters stay outside the action. Never accept a valid coordinate prefix followed by an invalid suffix.
- Two trailing periods are an unfinished range, not sentence punctuation. Three ASCII periods adjacent to a reference are also invalid; write a space before an ellipsis, or use the Unicode ellipsis character as prose punctuation. A Unicode ellipsis is a prose boundary and remains outside the action.
- Preserve authored signs, leading zeroes, corner order, and coordinate text in the source and displayed action. Normalize bounds internally only.

| Description text                                                 | Outcome                                                          |
| ---------------------------------------------------------------- | ---------------------------------------------------------------- |
| `At @1,2,3.`                                                     | Point action; final period remains prose                         |
| `(@-1,2,3..4,5,6), then continue.`                               | Range action; parentheses/comma remain prose                     |
| `At @+1,02,-3!`                                                  | Point action; authored numeric spelling preserved                |
| `@1,2` or `@1,2,3..`                                             | Validation error on the complete candidate                       |
| `@1,2,3junk` or `@1,2,3,4`                                       | Validation error; no partial action                              |
| `@1,2,3...`                                                      | Validation error; separate the ellipsis from the reference       |
| `@2147483648,0,0`                                                | Coordinate-domain validation error                               |
| `@mentions`, `name@1,2,3`, or `https://example.test/?p=(@1,2,3)` | Plain text                                                       |
| `@ 1,2,3`                                                        | Plain text; the separated `@` does not start a numeric candidate |

## Escape and migration — accepted at Q61

At an eligible left boundary, a run of one or more backslashes directly before a numeric `@` candidate suppresses that entire candidate. Consume exactly one backslash, leave the rest visible, and produce neither an action nor a coordinate diagnostic. There is no general backslash-unescaping rule; unrelated backslashes remain literal. Existing leading-line prose escapes keep their existing meaning.

Migration operates on parsed description contexts, not a global regular-expression replacement. For each numeric candidate that version 2 would interpret, diagnose, or suppress through the new coordinate escape, insert one additional backslash immediately before `@`, including when the candidate already has backslashes. This preserves literal display and avoids new errors from formerly ordinary prose. Leave comments, commands, titles, unrelated backslashes, and other formatting unchanged. The later Q77 amendment normalizes CRLF to LF in the viewer and CLI migration output, preserving BOM and final-newline presence. Preserve existing material references in the same prose.

| Version-1 description source     | Migrated version-2 source         | Display after migration                                                 |
| -------------------------------- | --------------------------------- | ----------------------------------------------------------------------- |
| `At @1,2,3.`                     | `At \@1,2,3.`                     | Literal `At @1,2,3.`                                                    |
| `At @1,2.`                       | `At \@1,2.`                       | Literal `At @1,2.`, with no new coordinate error                        |
| `At \@1,2,3.`                    | `At \\@1,2,3.`                    | Literal `At \@1,2,3.`                                                   |
| `At \\@1,2,3.`                   | `At \\\@1,2,3.`                   | Literal `At \\@1,2,3.`                                                  |
| `\# Inspect @1,2,3 with [stone]` | `\# Inspect \@1,2,3 with [stone]` | Existing literal `#` prefix and material icon; coordinate stays literal |
| `# Ignore @1,2,3`                | Unchanged comment                 | Excluded from rendered description                                      |

Only valid version-1 guides migrate, under their original validation/budget rules. Keep migration notices, unsaved-state behavior, manual saving, CLI behavior, and preservation of invalid older source as specified in the cuboid-range contract. Current valid version-2 source is never re-escaped on reopening.

## Integration and acceptance

Keep the format grammar, reference tokens, bounds normalization, and validation rules in the shared Rust core so browser and CLI validation agree. The renderer consumes validated reference bounds; it does not parse a second dialect. Editor coloring/completion follows the same version/context rules, including descriptions beginning on the `description:` line. Update the portable AI authoring skill and its format reference when implementation ships, with point/range examples, escaping, diagnostics, migration, and reference-versus-construction budget accounting.

Reference bounds cover complete block cells. In the existing renderer's coordinate convention, a point at zero spans `-0.5..0.5` on each axis; a normalized cuboid spans each lower endpoint minus `0.5` through each upper endpoint plus `0.5`. Use widened/checked calculations for bounds across the full signed-32-bit coordinate domain. Do not iterate over empty cells or add helper geometry to block entities or material totals.

Buttons must have readable coordinate labels, keyboard activation, visible focus, and an accessible selected state. Frame reference is a separate button, never nested inside the selection button. Active selection belongs to a description occurrence; clicking another occurrence replaces the active one even if its bounds match. Existing editor, dialog, and menu keyboard handling takes precedence over viewport shortcuts.

Acceptance scenarios:

1. A format-2 description mixes `[stone]`, `@1,2,3`, and `@0,0,0..4,2,4`. Material rendering stays intact; coordinates have separate keyboard-accessible actions. Titles and fold labels do not gain actions.
2. The lexical and migration tables pass in shared Rust tests and CLI validation, including signs, reversed/negative bounds, signed-32-bit limits, sentence punctuation, URL query text, nested literal brackets containing material references, and no valid-prefix activation on an invalid token. Diagnostics point to the original source occurrence rather than the step's `begin` line.
3. Migration preserves literal display with zero/one/multiple pre-existing backslashes, malformed numeric candidates, inline descriptions, structural prose escapes, material references, comments, and Unicode text. LF/CRLF input produces LF output per Q77, preserving BOM and final-newline presence. No original file is written automatically; reopening current-format source never adds more escapes.
4. Selecting a point/cuboid outlines its full cell region in amber and highlights occupied post-step blocks within it. Empty regions work without Minecraft assets; removed ghosts stay outside the reference target. Identical complete corners warn and select one cell; layers/lines do not warn.
5. Selection, switching between occurrences, click-to-clear, Escape, source edits, step changes, and accepted guide loads follow the lifecycle contract. Camera movement, slices, and H preserve selection. Coordinate selection and Frame reference remain disabled until current source and validated preview match.
6. Slices filter block highlights, dim clipped portions of the region outline, and produce the notice when entirely outside. Occlusion by build geometry does not hide the helper. Toggling H does not toggle the reference helper.
7. Clicking a reference leaves the camera unchanged. Frame reference frames its full bounds, including empty cells, without changing slices. Frame build, normal bounds, and thumbnails exclude the helper.
8. A reference spanning the full coordinate domain retains constant-size bounds, scans only existing blocks as necessary, and never expands its empty volume. Repeated references add no construction operations or material counts. Selecting/clearing a reference changes no authored source or saved guide content.

## Source findings before v2 implementation

Historical interview evidence below describes the baseline before these changes. Current delivery and verification are tracked in the roadmap and VERIFICATION.md.

- Material references use bracketed identifier-shaped text and resolve items before blocks. Unknown identifiers warn without invalidating the guide. Coordinate expressions containing commas or spaces inside brackets are literal prose today.
- There is no inline bracket escape. The existing leading-backslash escape only protects description lines starting with structural/change/comment markers. New literal-escape behavior needs a deliberate contract.
- Guide titles, step titles, descriptions, and fold labels share material-token rendering. Step-card and fold-placeholder titles are inside buttons; adding inline buttons globally would introduce nested interactive controls. Description-only interaction avoids changing those contexts.
- Snapshots expose cumulative post-step blocks plus additions and removed states. Existing change overlays rebuild separately and respect active slices. A coordinate highlight has no current lifecycle or interaction policy.
- Existing blocks can be selected by testing positions against a region without expanding every coordinate. Highlighting empty space requires a helper rather than block-state geometry. The planned Q54 accounting adds no construction-operation cost for these references.
- Recognizing previously literal prose as new coordinate markup can change migrated descriptions. Q45 authorizes targeted escaping during migration to preserve meaning, Q46 chooses the backslash escape, and Q60–Q61 settle grammar and compatibility cases.
- Description text on the `description:` line is stored directly after trimming, while subsequent lines pass through comment/change detection and the existing structural escape rule. For example, same-line `description: \+ @1,2,3` retains `\+`, while a following `\+ @1,2,3` line renders without that leading backslash. Migration must preserve both meanings.
- Parsed descriptions normalize line endings and discard some source context; they do not carry precise token source spans. Preserve the original source through location-aware edits rather than serializing parsed descriptions. New coordinate diagnostics require accurate source locations, including inline descriptions, structural escapes, Unicode text, and skipped comments/changes. Literal bracketed prose can contain both a new coordinate candidate and an existing nested material reference, so migration must preserve those tokens together.

Sources: [material parsing](../../crates/mcguide-core/src/references.rs), [text compilation and warnings](../../crates/mcguide-core/src/compile.rs), [token rendering](../../web/src/assets.ts), [step-card and instruction rendering](../../web/src/main.ts), [fold labels and completion](../../web/src/editor.ts), [snapshots](../../crates/mcguide-engine/src/lib.rs), [overlays](../../web/src/viewport.ts), [current format reference](../../.agents/skills/mcguide/references/format.md).

## Confirmation

The user confirmed the complete contract and stale-preview rule at Q62 on 2026-12-06. No source implementation or portable-skill update has started. The next interview covers URL sharing and remote guide loading.
