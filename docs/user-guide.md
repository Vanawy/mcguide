# Using MCGuide

**[Open the viewer](https://mcguide.vanawy.dev/)**, then choose **File → Open guide…**
to load a `.mcguide` file. The [example guide](../.agents/skills/mcguide/assets/example.mcguide)
is a small starting build.

## Load textures and models

Choose **Download game assets** to fetch Minecraft Java 26.3 models and textures
directly from Mojang, about 42 MB. The download supports progress, cancellation,
and official checksum verification. Enable **Remember assets on this device** to
cache them in your browser for later visits.

For offline assets, choose **Use local files…** and select a game JAR or a complete
asset ZIP. Optional resource-pack ZIP overlays change the appearance; the first
selected overlay has highest priority. With PrismLauncher, the client JAR is
normally in its shared `libraries/com/mojang/minecraft/26.3` directory rather than
the instance's Minecraft folder.

Game files are not bundled with MCGuide, hosted by the app, or committed to this
repository. Minecraft's [EULA](https://www.minecraft.net/en-us/eula) applies.

## Follow and inspect a build

| Action                                       | Control                                         |
| -------------------------------------------- | ----------------------------------------------- |
| Change steps                                 | Step cards or **Previous / Next**               |
| Snap to a flat view                          | Click an axis on the orientation gizmo          |
| Inspect the inside                           | **Slices** in the left toolbar, or **Alt+1** |
| Highlight additions and removed-state ghosts | **Highlight changes** or **H**                  |
| Show the origin marker                       | **O**                                           |
| Configure placeholder materials              | **View → Placeholders** or **Alt+4**            |

Slices shows a dashed bounding box with six cube grips and a top settings bar.
Hover or focus a grip to see its axis and coordinate. Drag a handle or
open **Properties** for X/Y/Z dual ranges and precise Min/Max coordinates. Typed
coordinates apply on Enter or blur; Escape restores the current value. Focus a
handle and use arrows for one block, Shift+arrows for ten, or Escape to cancel a
drag. Camera controls stay available away from handles.

**Outside opacity** fades excluded blocks without stacking their colors. Reset
restores all ranges and keeps opacity. The hand-shaped **Navigation** tool hides
slice controls while retaining the cut. Each tab remembers its inspection state;
opening another guide resets it. **Frame build** fits the retained blocks.

**View → Combine instruction-only steps** is on by default. Preparation steps join
the next construction step, shown as a range such as **Steps 1–3**. Final notes
join the last construction step. Every instruction and original source step is
retained.

Instruction material rows combine different states of the same block. Expand a
row to see each state's properties and coordinates. Item rows show item units
separately, with quantities at each coordinate. Item-only changing steps remain
separate construction steps.

## Edit and save

Editing is text-only. Use **File → Save / Save as…** to save explicitly. Browsers
with in-place saving update the selected file; other browsers download a copy.

Each tab recovers its own guide, unfinished source, selected step, and placeholder
choices after a refresh. Duplicated tabs can be edited independently. A fresh tab
can start from the last guide, while existing tabs retain their own drafts.
Draft recovery does not save to your `.mcguide` file. If recovery storage is
unavailable, the app asks you to save before reloading.

| Action                                               | Control                                                          |
| ---------------------------------------------------- | ---------------------------------------------------------------- |
| Autocomplete blocks, items, and properties                   | **Ctrl+Space**                                                   |
| Comment or uncomment lines                           | **Editor → Toggle line comment**, **Ctrl+/** or **Cmd+/** on Mac |
| Undo, search, Go to line, fold, or show step numbers | **Editor** menu                                                  |

Description prose is highlighted blue. Once `description:` starts, field-like
lines are also prose; put step fields before it. Displayed step numbers are editor
annotations, not source text.

Valid older files and recovered drafts migrate in memory with a notice. Saving
remains explicit. See the [format reference](../.agents/skills/mcguide/references/format.md)
for migration, conflict diagnostics, and expansion-budget rules.

## Check required materials

Open **Resources** for additional block-cell, explicit item-unit, and mob requirements.
Include temporary resources to account for construction needs, or turn the option
off for final-build counts. Matching block and item IDs stay in separate pools;
these counts do not infer inventory conversions or crafting costs.

The optional step field `exclude-materials: true` describes already-available
blocks, guide items, or mobs. Released stock is reused within its type, excluded steps
supply only shortfalls, and later
supplies do not erase earlier needs. Final-build counts credit supplied stock.
Unresolved supplies are identified separately in Resources and Copy list. See the
[counting contract](specs/exclude-materials.md) for examples.

## Author guides

New guides use `mcguide 2`, with inclusive cuboid ranges, clickable description
coordinates, and independent `placeholder:` materials. Optional `name:` suggests
a filename. Reader substitutions stay local and never change the guide source.

Read the [format reference](../.agents/skills/mcguide/references/format.md), or use
the [bridge example](../examples/bridge.mcguide) for ranges, temporary supports,
coordinate targets, and two configurable materials.

Guide items use separate commands such as `+ item water_bucket * 2 @ 0,0,0`
and `- item water_bucket @ 0,0,0`. Quantity defaults to one. Items persist until
removed and can share coordinates with blocks or other item types. Repeated
coordinate occurrences add quantities, including overlapping ranges. Each unit
counts toward the operation budget; item components/NBT are unsupported.

The [item example](../examples/items.mcguide) shows water blocks with visible
bucket items, partial removals, and reuse. Small static item models have quantity
badges; green +N/red −N indicate selected-step changes. Slices and coordinate
references use the authored anchor, despite the visual offset. Missing local
models/textures produce placeholders and warnings while preserving counts.
Adding water blocks does not automatically add buckets, and adding/removing a
bucket item never changes the water. The initial item layout remains subject to
rendered user review in this branch.

Use `+ mob villager * 2 @ 0,0,0` to mark villagers or other mobs the same way.
Mob resources remain separate from items, including spawn eggs and matching IDs
such as cod. Mob prose references use `[mob:villager]`; `[cod]` remains an item.
See the [mob example](../examples/mobs.mcguide) for shared coordinates, partial
removal, and reuse. Villagers have a static head with nose; supported native heads
are reused, and other mob types use named 3D markers. Professions, ages, and
simulation are outside this marker format. The final appearance awaits user review.

For AI authoring, copy the complete [mcguide skill directory](../.agents/skills/mcguide/SKILL.md)
into your agent's skill directory, including its references, scripts, and example.
Compatible agents can discover it directly within this repository.

Prefer concise wire placements such as `+ redstone_wire @ 0,1,0..4,1,0`. Omitted
directional connections are inferred using Java 26.3 static neighbor rules;
explicit directions override inference. Power defaults to 0 or the authored
value. The viewer does not simulate circuits or ticks.

## Share and load links

**File → Copy share link** validates the source and displays the complete URL for
an embedded snapshot. Source, comments, and formatting are preserved. Minecraft
assets and reader choices are excluded. URLs above 8,000 characters offer an
explicit long-link copy; downloading `.mcguide` is recommended for compatibility.

Recipients need an accessible app address. Anyone holding the link can read its
guide text: encoding is not encryption. Later edits do not update existing links.

**File → Open URL…** accepts a direct public HTTPS text URL, displays its host,
and waits for **Load**. The host must allow browser CORS access. Redirects and
obvious local/private destinations are rejected; this reduces local targeting
but does not guarantee DNS isolation.

Downloads and embedded decoding support Cancel without application byte/time
caps. Guide expansion still requires budget approval. Imports protect unsaved
work and replace the active guide only after validation and acceptance.

## Privacy and AI disclosure

Guides and game assets are processed on your device. Optional game-asset downloads
contact Mojang; **Open URL** contacts the displayed host after you choose Load.
The app does not call an AI service.

The **AI:X** icon offers a short, nonblocking usage tip, also shown on first
opening. **About → AI usage** opens the full disclosure; the full window does not
open automatically. Dismissal is remembered for that notice in your browser.
About also links to GitHub and vanawy.dev.

Read the [AI usage disclosure](../AI_DISCLOSURE.md) for the development workflow
and selected [0rwx](https://0rwx.com/) level.
