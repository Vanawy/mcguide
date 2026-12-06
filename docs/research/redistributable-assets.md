# Replacing MCGuide's local Minecraft JAR requirement

Researched 2026-12-06. Research only: no implementation, deployment, asset bundling, commit, or push is authorized by this note.

Follow-up: the user selected direct official download and browser caching. The implementation is specified in [official-assets.md](../specs/official-assets.md); the research below records the preceding comparison and does not claim that Mojang has separately approved MCGuide.

**Conclusion:** the JAR is an asset source, not a renderer requirement. A freely redistributable default is feasible in principle, but no complete, validated Java 26.3 replacement base was confirmed. Pixel Perfection Legacy is the strongest current art candidate; its actual 26.3 release still depends on missing vanilla models. Removing the manual file picker by downloading Mojang's official client in the browser is a separate, technically feasible approach that still uses proprietary assets.

## Why vanilla assets are not bundled

Mojang's EULA restricts redistribution of its software and content without specific permission. The Usage Guidelines also prohibit redistribution of game files and define assets to include models and textures. Permission to publish tools or screenshots does not itself grant permission to ship extracted game assets. A free renderer license does not relicense its inputs. This is the reason to retain a user-provided asset source or obtain separate permission rather than bundle vanilla textures/model JSON. [Minecraft EULA](https://www.minecraft.net/en-us/eula), [Minecraft Usage Guidelines](https://www.minecraft.net/en-us/usage-guidelines)

## What the renderer actually needs

MCGuide currently passes a base plus optional overlays to `prepareAssets`, with `version: "26.3"` and `defaults: "game"`. The installed `block-model-renderer` 3.3.0 accepts in-memory ZIP data (`File`, `Blob`, `Uint8Array`, `ArrayBuffer`) or a virtual handler implementing `read` and `list`; a local JAR is only one possible source. Its bundled assets are documented as fallbacks/overrides, not a complete vanilla base. [MCGuide asset adapter](../../web/src/assets.ts), [installed renderer asset documentation](../../web/node_modules/block-model-renderer/docs/assets.md), [upstream asset documentation](https://github.com/ewanhowell5195/block-model-renderer/blob/master/docs/assets.md)

A base must resolve blockstates to models, follow model parents, and provide every referenced texture for supported blocks/states. Replacing PNGs alone does not supply stairs, slabs, fences, rotation/state selection, or missing parent JSON. This dependency is directly visible in the Pixel Perfection example below. Exact 26.3 support therefore requires a coverage audit, independently licensed geometry/state definitions, and visual validation; a resource pack's compatibility label establishes that it works over Minecraft, not that it replaces Minecraft's base assets.

## Open-art candidates

| Candidate | Verified rights/version evidence | Practical use for MCGuide |
| --- | --- | --- |
| **Pixel Perfection Legacy** | Author release `26.3-97.2`, dated 2026-10-22, explicitly targets Java 26.3. CurseForge's license text and the Modrinth description say **CC BY-SA 4.0**; Modrinth's metadata instead labels CC BY 4.0. Preserve the stronger BY-SA attribution/share-alike requirements and resolve the discrepancy before selecting files. | Best current texture-art starting point. Author describes coverage as nearly all textures, not complete. Actual ZIP has unresolved model dependencies; cannot be used alone as a verified base. |
| **Pixel Perfection CE** | README states Java **1.16.2** support and CC BY-SA 4.0. Its contribution rules explicitly prohibit copying Minecraft content without permission. | Clearer documented provenance policy, but substantially older coverage. Useful for selected art, not a ready 26.3 base. |
| **Mineclonia / VoxeLibre media** | Their legal files separate GPL game code from media, chiefly Pixel Perfection-derived CC BY-SA 4.0, with other CC licenses and per-directory notices. Mineclonia is a Luanti game and calls itself incomplete. | Supplemental art sources with individual attribution/license checks. Luanti definitions and names require conversion; neither establishes complete Java 26.3 model/blockstate compatibility. |

Candidate sources: [Legacy release](https://www.curseforge.com/minecraft/texture-packs/pixel-perfection-legacy/files/9291439), [Legacy license](https://www.curseforge.com/minecraft/texture-packs/pixel-perfection-legacy/license), [Legacy author description and metadata](https://modrinth.com/resourcepack/pixel-perfection-legacy), [CE README](https://github.com/Athemis/PixelPerfectionCE/blob/28e38cab7c1f03f86364ef704f705bebcc13cb3d/README.md), [Mineclonia legal information](https://codeberg.org/mineclonia/mineclonia/src/branch/main/LEGAL.md), [Mineclonia README](https://codeberg.org/mineclonia/mineclonia/src/branch/main/README.md), [VoxeLibre legal information](https://github.com/VoxeLibre/VoxeLibre/blob/master/LEGAL.md).

### Concrete proof that Legacy is not a complete base

Inspected the author-distributed `Pixel Perfection 26.3-97.2.zip` from the Modrinth version API; SHA-1 `84bea1613db3af574de95d3f261f9e91e06babd6`. It contains 196 blockstate files, 1,135 files under `models/block`, and 2,096 files under `textures/block` (directory entries excluded). Its `blockstates/oak_planks.json` references `block/oak_planks`, but `models/block/oak_planks.json` is absent. `models/block/block.json` is also absent. One unresolved reference already disproves self-contained completeness; this was not a comprehensive coverage/provenance audit. [Author release metadata and download](https://api.modrinth.com/v2/project/pixel-perfection-legacy/version), [matching source blockstate at inspected commit](https://github.com/NovaWostra/Pixel-Perfection-Chorus-Eddit/blob/3ce5c701f2d167652f071f21144b2b0f46494608/assets/minecraft/blockstates/oak_planks.json), [source tree](https://github.com/NovaWostra/Pixel-Perfection-Chorus-Eddit/tree/3ce5c701f2d167652f071f21144b2b0f46494608/assets/minecraft/models/block)

CC BY-SA 4.0 permits redistribution and adaptations, including commercial use, with attribution, a license link, and change notices; adaptations must remain under the same or a compatible license. Track the art separately with per-file provenance and notices. Merely hosting a repository on GitHub proves no such permission. [Creative Commons license deed](https://creativecommons.org/licenses/by-sa/4.0/)

### Candidates to exclude from an unrestricted default

- **Faithful:** current license v4 permits many uses but explicitly restricts use as replacement Minecraft graphics where vanilla art would not be permitted; it also restricts paywalls, some donations, and other uses. It is not a general unrestricted open-art substitute. [Faithful license](https://faithfulpack.net/license/)
- **Unity:** current `1.21` branch license is **CC BY-NC-SA 4.0**. Noncommercial restrictions prevent treating it as freely reusable art for arbitrary deployment. [Unity license](https://github.com/Unity-Resource-Pack/Unity/blob/1.21/LICENSE.md)
- **Programmer Art Ultimate:** **CC BY-NC-ND 4.0**, declared support through 1.21, and explicitly an overlay requiring Minecraft's built-in Programmer Art. It neither removes the proprietary dependency nor permits normal adapted redistribution. [Author project page](https://modrinth.com/resourcepack/programmer-art-ultimate)

## Removing the manual upload without replacing the art

A separate root-agent probe on 2026-12-06 found Mojang's official version manifest reports latest release 26.3. Manifest and version-metadata responses provided `Access-Control-Allow-Origin: *`; an HTTP HEAD against the metadata's official client URL, with `Origin: https://mcguide.vanawy.dev`, returned 200 and the same CORS header. Metadata reported a 41,483,720-byte client download. These observations support a browser flow of official download → local extraction → cache, removing manual JAR selection while continuing to download the JAR internally. They do not prove that the complete end-to-end browser flow has been implemented/tested, and CORS is not a copyright license or independent authorization to redistribute the files. [Official version manifest](https://piston-meta.mojang.com/mc/game/version_manifest_v2.json), [Minecraft EULA](https://www.minecraft.net/en-us/eula)

## Implementation decision left open

For exact vanilla rendering, keep local assets or separately assess direct official download and caching. For a distributable open-art default, first run a bounded prototype using selected Pixel Perfection art plus independently authored model/state definitions, with explicit missing-block behavior. That prototype must measure supported 26.3 blocks and state coverage before claiming the JAR requirement is removed for arbitrary guides. Existing local JAR support remains the exact-art/offline alternative. No choice or implementation is made by this research.
