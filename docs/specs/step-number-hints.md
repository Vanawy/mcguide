# Step-number badges and Editor menu

Status: complete contract and stale-source navigation guard approved by the user at Q128 on 2026-12-06, following decisions Q121–Q127. Priority 7. Implemented in v2; see [VERIFICATION.md](../../VERIFICATION.md) for automated coverage and remaining browser checks.

## Requested outcome and inherited scope

Infer each step's one-based number from source order and show it immediately after `begin` as an uneditable inline hint, like inferred types in a Rust editor. Update numbers after insertion, deletion, or reordering. Hints are not source text and must not enter copy/paste, saved/exported/shared `.mcguide` text, CLI output, validation, undo history, or dirty-state comparison.

This is an editor/view feature, not a new format field or version. Keep actual `begin`/`end` syntax and existing folding/source-navigation behavior. Valid-source numbers must agree with the viewer's one-based step numbering. The v2 implementation also includes the separately approved [instruction-row design refinement](instruction-rows.md).

## Accepted decisions — Q121–Q127, with user amendments

- **Q121 — Badge text, amended by user:** display `#step1`, `#step2`, etc. as subdued inline badges immediately after `begin`, with a bordered/background label treatment. The user's illustration `begin [#step1]` uses square brackets to depict the badge boundary, not literal brackets or source text. Preserve readability in the light theme; no editable number/comment is inserted.
- **Q122 — Folding:** keep the number visible when the step body is folded; retain the existing readable folded-title behavior alongside it. Do not duplicate the number inside the fold-title replacement when the adjacent inlay already shows it.
- **Q123 — Preference/menu, amended by user:** enable badges by default with a checked Step numbers item in a new top-level Editor menu, not View. Remember the visual preference locally. Include Fold all/Unfold all in Editor and inspect other fitting editor commands. No new badge keyboard shortcut is required; the Source pane keeps its existing shortcut.
- **Q124 — Draft numbering:** derive ordinals immediately from exact unescaped `begin` marker lines in the current editor text, rather than waiting for successful world validation or reusing the last valid guide's source spans. Number open/unclosed markers and even nested marker lines in source order while diagnostics handle structural validity. Comments, escaped literal `\begin`, inline `description: begin`, and malformed `begin ...` lines do not get hints. These are source-order hints, not a claim that an invalid draft's markers are valid compiled steps.

- **Q125 — Other Editor actions:** expose Undo/Redo, Find/Replace…, and Go to line… alongside the required Fold all/Unfold all and Step numbers. Reuse existing CodeMirror commands, panels, and shortcut behavior rather than adding a second editing/search implementation. Disable unavailable Undo/Redo based on current history.
- **Q126 — Folding placement:** move the existing Source-toolbar Fold/Unfold-all buttons into Editor rather than duplicating them in both places. Keep Source Close and the existing fold gutter/keyboard shortcuts. The menu entries explicitly say Fold all/Unfold all.
- **Q127 — Command focus/visibility:** invoking an editing/search/folding menu action opens Source if hidden and targets its remembered cursor/selection. After closing the menu, focus the editor or the command's own search/go-to control appropriately; do not restore focus to the menu trigger afterward. Toggling Step numbers changes only the preference and need not open Source or move the caret.

## Stale-source navigation guard — approved at Q128

Automatic source reveal from selecting a preview step occurs only when current source matches the validated guide. While source is invalid/pending, preview step navigation remains available but does not scroll to obsolete source positions. Editor Go to line and badges always use current editor text. The user approved this guard at Q128.

## Badge and numbering contract

Use a small noneditable `#stepN` badge immediately after the source keyword, with N starting at 1. Its subtle border, rounded label background, and spacing are visual decoration, not literal brackets or inserted characters. Follow light-theme tokens and readable contrast. Do not change source indentation or trailing whitespace to make room. On an indented `begin` line, position the badge after the keyword itself rather than after trailing authored spaces. Do not add a number to `end`.

Count exact trimmed `begin` lines across the current source, not a stale compiled guide or only visible lines. Recompute after typing, completion, paste, undo/redo, line moves, insertion/deletion/reordering, full-file replacement, migration, and recovery. Update locally without invoking full world compilation. Valid documents must agree with the viewer's one-based step numbering. In invalid drafts, ordinals are lexical source positions; nested/unclosed markers still get numbers and existing diagnostics explain why they are not valid compiled steps.

| Current source line/context                           | Badge behavior                                        |
| ----------------------------------------------------- | ----------------------------------------------------- |
| `begin`                                               | Next source-order badge                               |
| Indented `begin` with trailing whitespace             | Same, immediately after keyword; whitespace unchanged |
| Exact nested `begin` in an invalid step               | Next badge; nesting diagnostic remains                |
| Unclosed `begin` at the end of a draft                | Numbered immediately; missing-end diagnostic remains  |
| `# begin`                                             | No badge                                              |
| `\begin` or inline `description: \begin`              | No badge                                              |
| `description: begin` or prose containing begin        | No badge                                              |
| `begin # comment`, `begin 2`, `Begin`, or `beginning` | No badge                                              |

A bad/missing format header does not make these lexical hints authoritative validation. Comments/escaped prose are not steps. Existing parser and invalid-draft fold recovery may differ from lexical numbering; do not silently change parser semantics or renumber the preview to match an invalid draft.

## Source, cursor, folding, and accessibility

Use display-only CodeMirror decorations/widgets, not a source rewrite or hidden source comment. Badges have no textual offsets, tab stops, editing actions, or separate undo entries. They must not be editable, searchable/replaced as source, cut/copied as source, or serialized to save/download/share/CLI output. Showing/hiding/renumbering them never changes source dirty state or requests budget approval. The existing LF ingress/output policy remains independent.

Keep normal caret movement, selection, Backspace/Delete, line navigation, completion, and line reordering working at the end of `begin`. A caret at that source boundary remains a normal source position; the widget does not consume keystrokes or create phantom spaces. Styling excludes badge text from ordinary user selection, while editor copy/cut continues to serialize document text. Check drag selections and editor-to-page copy paths rather than relying solely on widget DOM being noneditable.

Give badges a readable accessible description such as “Inferred step 1” that distinguishes the annotation from authored syntax, without adding a focus stop or action. Ensure the source editor remains labeled, keyboard-complete, and readable at zoom/high contrast. Screen-reader behavior needs manual verification; installed widget APIs do not establish it automatically.

Folding preserves the opening begin line and its adjacent badge. Retain the folded title/reference rendering and fold-gutter/shortcut behavior; do not inject another generated step number into the title placeholder when the badge already shows it. An authored number inside a title remains authored text. With badges off, folding still works. Badge updates/toggling must not unfold bodies, move the caret, change selected preview step, or steal focus.

## Editor menu

Add Editor alongside File, View, and Assets using existing menu styling and keyboard conventions. Keep source-pane visibility under View and its existing pane shortcut. Editor contains these groups:

| Group             | Items                                 |
| ----------------- | ------------------------------------- |
| History           | Undo; Redo, disabled when unavailable |
| Navigation/search | Find/Replace…; Go to line…            |
| Editing           | Toggle line comment (Ctrl+/; Cmd+/ on Mac) |
| Folding           | Fold all; Unfold all                  |
| Display           | Checked Step numbers toggle           |

Find/Replace uses the existing CodeMirror search panel, including its replacement controls; Go to line uses the existing editor command. Reuse platform-appropriate existing shortcuts and show their hints accurately. Do not invent a separate search engine, application-wide text interception, or independent undo stack. Move the current Source-toolbar Fold/Unfold-all buttons to this menu; retain Source Close and the editor's fold gutter/keymaps.

For editing/search/folding commands, open Source if hidden, preserve its stored selection as the command input, close the app menu, and focus the correct destination. Undo/Redo/folding use the editor; Find/Replace and Go to line use their own controls. Menu-trigger restoration must not run afterward and steal focus. Command-specific normal selection changes remain valid; Go to line may move the caret, and Undo/Redo retain CodeMirror's standard history behavior.

Step numbers is a global local visual preference, on by default and remembered across drafts/files. Changing it does not open Source, change its caret, alter world/source state, or create a history entry. Honor normal menu closing/focus restoration without jumping into a hidden editor. If storage is unavailable, the current-session toggle still works. No extra badge shortcut is introduced. Existing editor completion/search/history/fold bindings keep their precedence, and app viewer shortcuts remain excluded while editing or using menus/dialogs.

## Integration and acceptance

Derive decorations from current CodeMirror text, with stable source-order ordinals for visible and offscreen markers. Cache/update the marker index/decorations rather than compiling the guide or rebuilding unrelated view state on a preference/viewport change. Ensure stale asynchronous work cannot reintroduce old numbers after replacing a document. No new Rust format field, migration step, validation rule, file schema, or CLI output is needed.

Product/AI format guidance must distinguish rendered `#stepN` badges from `.mcguide` syntax: actual marker lines remain simply `begin`. Agents copying the viewer's examples must never write the badge/brackets into authored files. Current parser/validation remains responsible for source validity; the badge is an editor annotation.

Required checks to implement; none are claimed passing feature/browser tests yet:

1. Number multiple valid steps, indentation/trailing whitespace, instruction-only steps, and the marker table. Verify agreement with compiled one-based steps when valid, and lexical current-text numbering under invalid headers/nesting/unclosed steps.
2. Insert/delete/reorder/paste/undo/redo/replace/recover/migrate while folded and unfolded. Offscreen numbers become correct when scrolled into view. Turning badges off/on preserves folds, selection, source, dirty state, and preview step.
3. Source copy/cut/paste, selections crossing badges, Backspace/Delete/caret movement, Find/Replace, save/download/share, CLI validation, and source snapshots exclude badge labels and borders. Check cross-element selections and accessibility manually.
4. Editor menu keyboard opening/roving/closing, unavailable-history states, platform shortcut hints, hidden-Source commands, search/go-to control focus, fold-all/unfold-all behavior, retained gutter keys, Source Close, and removal of redundant toolbar controls follow the focus contract.
5. Remembered/on-by-default Step numbers, persistence denial, zoom/narrow/high-contrast rendering, and screen-reader labels remain usable. Unknown/invalid guide content does not require full compilation to display/update badges.
6. Confirm the Q128 source-reveal guard: valid step selection can reveal current source; invalid/pending drafts keep preview navigation without scrolling to stale spans. The current-text Go to line command works independently.

## Confirmation

The user approved this complete contract and the stale-source reveal guard at Q128. All seven feature specs and the v2 instruction-row refinement are approved; implementation follows the agreed order. Commits and pushes still require separate approval.

## Source findings before v2 implementation

Historical interview evidence below describes the baseline before these changes. Current delivery and verification are tracked in the roadmap and VERIFICATION.md.

The editor has the current CodeMirror document synchronously, while application validation is debounced and can retain an older valid guide/step span after errors. The parser recognizes exact trimmed marker lines; the existing fold service counts exact trimmed begin/end lines and differs from parser recovery for invalid nested steps. A source-order display therefore needs its own explicit invalid-draft policy rather than borrowing last-valid step ordinals.

The installed CodeMirror supports display-only inline widgets/decorations with noneditable DOM and no source positions. Normal editor copy/cut serializes document text and excludes widget labels; cross-element DOM selections need explicit styling/manual verification. Widget accessibility labels are not supplied automatically. Existing fold ranges leave the opening begin line visible. These facts support decoration-based badges without source/history mutation.

Current menus are File/View/Assets. Source has Fold-all, Unfold-all, and Close buttons. Installed CodeMirror already provides history, Find with replacement controls, Go to line, and folding keymaps, though the app currently exposes only fold/unfold wrappers. The menu helper currently restores trigger focus after an action, which can steal focus from search/go-to controls opened during that action. Q127 explicitly settles the desired behavior rather than inheriting that focus bug into Editor.

Sources: [editor](../../web/src/editor.ts), [current-source validation/navigation/keys](../../web/src/main.ts), [layout](../../web/src/layout.ts), [menu helper](../../web/src/menus.ts), [parser](../../crates/mcguide-core/src/parser.rs), and installed CodeMirror view/commands/search/language types and implementation. These are read-only source/API findings; no feature code or runtime accessibility/browser checks have been produced.


## Description scope and line comments — 2026-12-07 follow-up

The user requested clearer description highlighting after field-like prose was
mistaken for active metadata. Highlight current description prose blue with a
translucent blue line tint, including apparent fields after `description:`.
Preserve distinct syntax for actual metadata, changes, and whole-line comments;
changes and comments do not end description scope. Escaped reserved lines remain
prose, and `end` resets scope. Highlight current invalid drafts without depending
on the last valid compiled guide. Explain the boundary in the Source pane, and
keep selections visible over the description tint.

Add Editor → Toggle line comment with Ctrl+/ (Cmd+/ on Mac), backed by
CodeMirror's line-comment command and the format's `#` marker. With no selection,
toggle the current line; with a selection, toggle the selected lines. Preserve
indentation, editor focus/selection, and undo/redo. The shortcut edits only from
the editor content, yielding to Find and other text fields.
