# Menu ellipses

Researched 2026-12-06. The table records the reviewed baseline; the design pass subsequently applied the two corrections below.

## Convention from primary sources

A trailing ellipsis (`…`) means the command needs the user's input or another choice before it can finish. Apple states this explicitly in its current [Human Interface Guidelines: Menus](https://developer.apple.com/design/human-interface-guidelines/menus#Labels). It is a useful promise: selecting the command starts a task with another decision ahead.

Microsoft makes the boundary explicit: opening another window alone does not justify an ellipsis. About, Help, Options, Properties, and Settings display their destination without requiring input to complete that display action. Confirmation counts as further input. For ambiguous labels, consider the usual user action; viewing information needs no ellipsis. Submenus use an arrow rather than a trailing ellipsis. Microsoft's examples distinguish `Save` from `Save as...`. [Microsoft: Menus, “Using ellipses,” “Standard menus,” and “Submenu names”](https://learn.microsoft.com/en-us/windows/win32/uxguide/cmd-menus#using-ellipses)

Those Microsoft pages are explicitly Windows 7-era guidance, not current Windows visual-design specifications. Their relevant command semantics agree with current Apple guidance. The [command-button guidance](https://learn.microsoft.com/en-us/windows/win32/uxguide/ctrl-command-buttons#design-concepts) repeats the same input-versus-display distinction and treats slow execution separately through busy feedback. Therefore a command's processing time alone does not justify a trailing ellipsis. Text such as `Loading guide…` is a progress message, a different context from a command label.

## Current MCGuide commands

Labels are declared in [layout.ts](../../web/src/layout.ts) and [v2-layout.ts](../../web/src/v2-layout.ts). The recommendations below apply that convention to the current handlers; they are proposals, not requirements quoted from either platform.

| Current label | Actual behavior | Recommendation |
| --- | --- | --- |
| `Open guide…` | Requires a file selection; may also require accepting replacement of unsaved source. | Keep. |
| `Save` | Writes directly when a file handle exists; otherwise requests a destination where supported, or downloads a copy. | Keep the standard `Save` label; a first-save destination prompt does not require renaming the ordinary save command. |
| `Save as…` | Discards the existing destination and requests a new one where supported. The browser fallback downloads directly. | Keep for the destination-selection command. The download fallback is a capability difference, not another input step. |
| `Update assets…` | Opens a form where the user selects files and explicitly loads them. | Keep: updating requires those choices, rather than merely viewing the form. |
| `Find/Replace…`, `Go to line…` | Opens editor controls to supply a query/replacement or line number. | Keep. |
| `Open URL…` | Opens an initially empty URL form; loading needs a URL and explicit action. | Keep. |
| `Copy share link…` | Prepares the link and attempts to copy it automatically for ordinary links; long links require another Copy choice, and clipboard failures need manual copying. | Prefer `Copy share link` for current normal behavior. If every invocation instead requires an explicit Copy choice, the ellipsis would describe that changed interaction. |
| `Resources…` | Displays the resource report immediately; filters, sorting, and copying are optional subsequent actions. Header button `Resources` invokes the same handler. | Change to `Resources`. Displaying the report completes the named action. |
| `Migrate to format 2` | Prepares and automatically accepts a valid migration under the approved operation budget. Exceptional invalid/over-budget results display review controls. | Keep without ellipsis; normal migration needs no additional input. |
| Undo/Redo, folding, view toggles, `Find origin` | Applies the command or changes visibility/state directly. | Keep without ellipses. |

Behavior evidence: [main.ts](../../web/src/main.ts) binds editor, save, and asset actions; [editor.ts](../../web/src/editor.ts) dispatches find/line controls; [storage.ts](../../web/src/storage.ts) implements picker and download paths; [guide-transfers.ts](../../web/src/guide-transfers.ts) implements opening, sharing, and automatic migration acceptance; [reader-ui.ts](../../web/src/reader-ui.ts) opens and renders resources.

The two label inconsistencies are `Resources…` and the normal automatic-copy path of `Copy share link…`. Neither progress dialogs nor exceptional recovery prompts make every invocation an input-requiring command.

Applied in the design pass: `Resources` and `Copy share link` now omit the ellipsis. Their behavior remains unchanged.
