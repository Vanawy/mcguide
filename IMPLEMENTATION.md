# Implementation roadmap

The approved specification is [SPEC.md](SPEC.md). Work is local; commits and pushes require user approval.

1. **Workspace and contracts — complete.** Native Rust core, ECS engine, validator CLI, WASM adapter, and TypeScript browser shell. Parsing/replay are independently testable.
2. **Format and validation — complete.** Agreed grammar, pinned Java registry, references, transactional guide compilation, and conflict diagnostics. The shipped skill example validates through the CLI.
3. **ECS and browser bridge — complete.** Reversible step selection, stable snapshots, material summaries, and native/WASM contract checks.
4. **Viewer and editor — implemented.** Local assets, Minecraft geometry, orientation gizmo, slice ranges, overlays, lazy thumbnails, docked instructions, folding, and icon autocomplete. The user confirmed asset rendering; the full interaction matrix still needs manual verification.
5. **Verification and follow-up — initial checks complete.** Automated checks, native performance measurement, and the skill's real-validator authoring trial pass. Browser automation was unavailable; the user confirmed asset rendering. Broader manual interaction/GPU checks remain documented in VERIFICATION.md. The light theme and a user-directed UX refinement pass are implemented; rendered review and broader interaction checks remain open.

Tests follow the source-to-validated-guide/replay seam from the spec. The roadmap tracks deliverable slices rather than one task for every file.

## V2 delivery — implemented locally

All contracts were approved through Q128 on 2026-12-06. Work followed the agreed order:

1. **Format 2 and spatial tools:** inclusive cuboid ranges, preflight budgets, bounded diagnostics, shared version-1 migration, optional origin marker, and clickable description coordinates. Contracts: [ranges](docs/specs/cuboid-ranges.md), [origin](docs/specs/build-origin.md), [references](docs/specs/coordinate-references.md).
2. **Sharing and imports:** versioned MCG binary envelope, exact UTF-8/gzip transport, selectable share links, explicit long-link copying, filename rules, protected staged imports, and consent-based HTTPS loading. Compilation and transport use cancellable workers. [Contract](docs/specs/url-sharing.md).
3. **Reader tools:** independent placeholder choices with logical occupancy, concrete states/None/checker cubes, local persistence, and whole-guide peak/final resource totals. Contracts: [placeholders](docs/specs/placeholders.md), [resources](docs/specs/resources-summary.md).
4. **Editor and instruction refinement:** current-text step badges, Editor menu commands, stale-source reveal guard, adjacent quantities/icons, and responsive Source/Placeholders docking. Contracts: [editor](docs/specs/step-number-hints.md), [rows](docs/specs/instruction-rows.md).
5. **Tooling and verification:** portable format-2 AI skill, Rust-backed CLI/helper, shipped examples, Rust regressions, production WASM checks, transport/URL/filename checks, TypeScript, and static build. See [VERIFICATION.md](VERIFICATION.md) for evidence and outstanding real-browser checks.

No commit or push is authorized by implementation approval. Rendered review and actual browser interaction checks remain outstanding because the computer-use browser host is unavailable.


## Materials-excluded steps — implemented locally

Approved on 2026-12-07 after the Q1–Q11 interview. Optional step-level
`exclude-materials:` now passes through shared Rust parsing/compilation to the
browser. Resources calculates chronological additional stock and final-build
credits, preserving reusable stock and original source-step attribution. Relevant
unassigned stock has separate notes in Resources/Copy list; multiple interacting
unassigned supplies remain conservatively incomplete until resolved.

Editor completion, portable authoring guidance, regression cases, and rendered
Resources/combined-step checks cover the extension. See the
[contract](docs/specs/exclude-materials.md) and [verification](VERIFICATION.md).
The separately reported [error-feedback issue](docs/specs/error-feedback.md)
remains pending.


## Guide items — implemented; rendered behavior approved

The user approved Q1–Q14 and final specification confirmation in the isolated
`codex/non-block-items` worktree. Rust handles quantified item commands, independent
co-location, exact replay, and separate item-unit stock accounting. Browser
integration covers real item geometry, quantity/change badges, slicing/references,
item-only scenes/steps, thumbnails, editor completion, and missing-asset fallbacks.
The portable format reference, skill example, and `examples/items.mcguide` cover
the extension. [Contract](docs/specs/guide-items.md).

Native, WASM/worker, DOM integration, production build, and isolated Chromium
rendering/asset-switch checks passed. Standards and Spec reviews have no remaining
material findings. The user approved Q11 after the camera-facing correction on 2026-12-10. The original checkout is preserved; its newer slice work is now integrated
through the user-requested read-only main working-tree snapshot. Publication was
subsequently authorized on 2026-12-10, as recorded below.

## Planned features under specification

- [Slice inspection rework](docs/specs/slice-inspection.md): includes an
  Adobe-style viewport toolbar, six box-shaped boundary handles, paired ranges,
  and non-stacking outside context. Approved through Q31 and implemented locally;
  automated/browser checks and independent standards/spec/visual reviews are
  complete. The review's slider-overlap finding is fixed and rechecked.
- [Guide items and mobs](docs/specs/guide-items.md): implemented locally with
  separate quantified Resources accounting; rendered behavior was approved on 2026-12-10.

## Deferred features

- [Native CLI structure rendering](docs/specs/native-cli-rendering.md): Rust-only
  image export of the structure, with no browser/Node.js dependency or web UI.
  Not yet specified, prioritized, or implemented.


## Guide mobs and latest main integration — implemented locally

The approved Q16–Q17 extension adds plain pinned mob types using shared counted
markers, without entity simulation. Villager head/nose and supported native heads
use local assets; other valid mobs use named markers. Commands, explicit prose
references, editor completion, independent resource stock, replay, and view tools
preserve item semantics while separating item/mob identity and units.

The worktree now includes main through `3545035`, including selected-step slice
bounds. All local feature work was backed up before merging; the original checkout
was preserved. The user subsequently accepted the camera-facing marker result
and authorized publication on 2026-12-10.


## Publication approval — 2026-12-10

The user approved committing, pushing, and deploying the completed item/mob work
after the camera-facing fix, superseding earlier publication restrictions.
The portable MCGuide authoring skill and installed copy are included in release
validation. Deployment must use the committed revision.
