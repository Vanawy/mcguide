# Reader regression captures

Run the normal Vite dev server, then `node web/scripts/serve-reader-fixtures.mjs`
from the repository root. The dev-only proxy holds the fixture's document load
until its asynchronous assertions settle, so the screenshot captures final state.
It does not ship in the production build or control a user's browser/session.

Use the Impeccable skill launcher with an installed Chromium executable; set
`IMPECCABLE_BROWSER` if the executable is outside its default search paths:

```sh
.agents/skills/impeccable/scripts/impeccable shot 'http://127.0.0.1:5174/scripts/fixtures/reader-regressions.html?view=combined' --viewport 1440x1000 --out /tmp/reader-combined
python web/scripts/check-reader-captures.py /tmp/reader-combined/1440x1000.png
```

Views: `editor` checks blue description scope, field-like prose, menu commenting,
Mod-/ on current/selected lines, indentation, undo/redo, focus, and search-field
isolation. Capture each viewport in a separate invocation: fixture first-visit
checks require a fresh profile.

Views: `materials` checks exclusion metadata, mixed-card source attribution, stock
counts in both modes, unresolved supply notes, full-copy fallback under search,
and live mapping refresh. Add `capture=unassigned` or `capture=labels` to capture
those final states after the same assertions.

Views: `tip` checks the nonblocking first-visit notice; `about` checks icon/full
disclosure, dismissal/focus recovery, and About links; `combined` checks material
rows, all merged prose, step ranges/navigation, and toggling back to individual
steps; `import` additionally checks the unsaved-guide review and action contexts.
The individual-step toggle checks restore both leading and trailing instruction
positions instead of accepting the group's construction step as the selection.
`wire-visual` opts into downloading official game assets and captures the actual
wire geometry/thumbnails. Each normal capture starts with an isolated browser
profile; cached browser state is not a fixture dependency. The game archive is
stored only in that browser's local cache, never in the app release/repository.

The focused selection case uses Vite directly:

```sh
.agents/skills/impeccable/scripts/impeccable shot http://127.0.0.1:5173/scripts/fixtures/editor-selection.html --viewport 600x420 --out /tmp/editor-selection
python web/scripts/check-editor-selection.py /tmp/editor-selection/600x420.png
```

The pixel checkers require Pillow. Stop the fixture proxy after reviewing the
captures. These captures complement Rust/WASM and presentation tests; a marker
asserts its fixture's actual DOM checks, not every possible app interaction.

## README screenshots

Use `view=readme-build` and `view=readme-slices` at 1440×1000 to capture the
bridge example with oak choices, actual textures, and settled thumbnails. These
modes download the official assets into their isolated browser profile and omit
the visible PASS badge for publication. Failed assertions still show an error.
The slices view enables Z 0…1 and keeps the source editor visible.

Export the captures as `docs/images/guide-view.webp` and
`docs/images/slices-editor.webp` with `magick INPUT.png -quality 82 OUTPUT.webp`.
The screenshots belong to documentation, not the production app distribution.

## Draft recovery across tabs

Capture `/scripts/fixtures/draft-tabs.html` through the fixture proxy to exercise
actual IndexedDB, sessionStorage, and native Web Locks in separate browser tabs.
It writes different drafts in alpha/beta tabs, opens gamma from alpha to copy its
sessionStorage, then navigates all three documents and verifies independent
source, filename, step, and reader choices. Reloads must retain each record ID.
Tabs close after the result. The ordinary PASS-marker pixel checker applies.

The fast `npm --prefix web run test:drafts` test additionally runs the actual
application save/recover source against a shared persistence adapter and native
Node Web Locks, including large sources, legacy recovery, storage failures,
fallback migration, and ordered writes.
