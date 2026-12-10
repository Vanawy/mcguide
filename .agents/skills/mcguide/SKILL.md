---
name: mcguide
description: Create, edit, or review .mcguide Minecraft build guides, including step diffs and icon-bearing instructions.
---

# MCGuide authoring

Use this skill for `.mcguide` source documents. It describes the build-guide format, not a Minecraft command language or a general schematic format.

Before authoring or reviewing a guide, read [references/format.md](references/format.md). It is the authoritative grammar and replay contract. For a starting document, use [assets/example.mcguide](assets/example.mcguide); use format 2 for new guides and preserve the pinned game target. For existing format-1 files, validate before using the shared migration; do not merely change the header.

## Work with the guide

1. Determine the requested construction sequence and the state immediately before the edited steps. For an existing guide, inspect later steps that read/remove affected positions; their guards may also need updates.
2. Express each meaningful construction action inside explicit `begin`/`end` markers. Add optional titles/instructions with references such as `[redstone]` where material identification helps. Choose step boundaries for the builder's understanding, not a fixed number of blocks.
3. Run `python scripts/validate.py PATH_TO_GUIDE --json` from this skill directory. It uses the installed `mcguide` CLI, `MCGUIDE_BIN`, or this repository's Rust CLI; all share the viewer's compiler. Address every error; keep unknown text references visible as warnings rather than silently changing the intended material. If the validator is unavailable, state that runtime validation was not performed.

The result is ready when the requested sequence replays, explicit removals match their preceding state, later dependent steps remain valid, and validation status is reported accurately.

## Authoring invariants

- Block commands use actual block IDs. `[redstone]` in prose resolves an item icon; adding wire uses `redstone_wire`.
- Guide-item commands use `+ item <id> [* N] @ ...` and matching removals. Items coexist with blocks and each other; repeated coordinate occurrences add quantities. Consult the format reference’s Guide items section before adding item units or planning their reuse.
- Mob markers use `+ mob <id> [* N] @ ...` and matching removals, inheriting item quantity/replay rules. Keep mob, item, and block resources separate; use `[mob:villager]` for prose references. Read the Guide mobs reference section for supported scope and rendering fallbacks.
- A replacement is an explicit removal plus addition at the same coordinate. Removals are evaluated before additions within the step, regardless of textual order.
- Additions receive registry defaults for unspecified properties, except automatic redstone-wire connections. Prefer `+ redstone_wire @ x,y,z` or a range: the viewer infers omitted north/east/south/west connections from the build. Specify `power` only for an intentional static power display (default 0); this is not circuit simulation. Keep explicit directions for deliberate overrides/dots. Specify other blocks' required orientation explicitly. Prefer ID-only removals such as `- oak_log @ 1,2,3`; add property guards only for an intentional state check.
- Description text begins after `description:` and ends at `end`; change lines and whole-line comments are excluded. Use the reference's escapes for prose beginning with reserved syntax.
- The viewer preserves authored states. Represent a changed block state as a replacement; use instruction-only steps for waiting/checking rather than inventing timers or simulation commands.
- Prefer inclusive cuboid ranges for uniform regions; preserve comments and source formatting when editing. The full guide's raw operations (block visits and item/mob units per visit), including removals and overlaps, count against the 100,000 default budget before coalescing.
- Treat `requested-budget:` as a request only. Obtain user approval before passing a higher `--budget`; reuse an already approved same-guide/session ceiling. Report budget failures rather than silently bypassing them.
- Mark steps describing already-available blocks, guide items, or mobs with `exclude-materials: true` before `description:`. The flag is step-local; replay and instruction counts stay intact. Resources reuses stock before supplying shortfalls, so repeated excluded placements do not create extra supply. See the format reference for chronological and final-build counting.
- Use distinct property-free `placeholder:` IDs for independently configurable materials/states. Reader choices never replace their logical IDs in source or removal commands.
- Use bare coordinate targets in descriptions and escape formerly literal numeric `@` text as documented. Keep optional `name:` independent of display `title:` and inferred step labels out of the source.
