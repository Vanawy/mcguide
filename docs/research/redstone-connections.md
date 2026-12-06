# Java 26.3 redstone wire visual connections

Researched 2026-12-06 against Mojang's official Java 26.3 client. Scope: infer wire `north/east/south/west` appearance from neighboring block states. This does not calculate power, execute updates, enforce survival, or simulate block entities.

## Primary evidence and reproducibility

The inspected local JAR is byte-identical to Mojang's published client: SHA-1 `e877b6a07acd633fb3bb475002175cec036e7b87`, 41,483,720 bytes. The exact download is identified by the [official 26.3 version metadata](https://piston-meta.mojang.com/v1/packages/1b9e8c024b5f63994b6fe842d1adec0ea25bc264/26.3.json), obtained through the [official version manifest](https://piston-meta.mojang.com/mc/game/version_manifest_v2.json). All game-behavior claims below refer to classes/methods in this [official client JAR](https://piston-data.mojang.com/v1/objects/e877b6a07acd633fb3bb475002175cec036e7b87/client.jar). No third-party decompiled-source mirror was used as evidence. Mojang explains the removal of obfuscation in its [first-party announcement](https://www.minecraft.net/en-us/article/removing-obfuscation-in-java-edition).

`javap -p -c -classpath <client.jar> <class>` exposes the relevant method bodies without launching the client. The researcher used the Java tools in PrismLauncher's `java/java-runtime-epsilon/bin/`. The table records exact bytecode evidence locations; these are method-relative bytecode offsets, not source line numbers.

| Class and method | Evidence |
| --- | --- |
| `RedstoneWireBlock.getStateForPlacement` | Offsets 0–16 pass `crossState` to `getConnectionState`. |
| `RedstoneWireBlock.getConnectionState` | 0–49 capture input dot status, recompute connections from the default dot, preserve an isolated input dot; 50–241 complete straight/cross arms. |
| `RedstoneWireBlock.getMissingConnections` | 0–23 negate the block-above conductor predicate; 25–120 query horizontal connecting sides. |
| `RedstoneWireBlock.getConnectingSide(BlockGetter,BlockPos,Direction,boolean)` | 17–91 upward branch; 92–134 lateral/downward fallback. |
| `RedstoneWireBlock.canSurviveOn` | 0–27 accept a FULL-sturdy upper face or `Blocks.HOPPER`. |
| `RedstoneWireBlock.shouldConnectTo` | The position-only overload supplies null direction; the state overload delegates to `BlockState.shouldRedstoneWireConnectTo`. |
| `BlockBehaviour.shouldRedstoneWireConnectTo` | 0–17 require `isSignalSource` and non-null direction. |
| `RepeaterBlock.shouldRedstoneWireConnectTo` | 0–34 accept facing or opposite facing. |
| `ObserverBlock.shouldRedstoneWireConnectTo` | 0–17 accept facing only. |
| `BlockBehaviour.BlockStateBase.isFaceSturdy` | The three-argument overload supplies `SupportType.FULL`. |

The independent exporter [ExportRedstoneTraits.java](../../tools/registry/ExportRedstoneTraits.java) bootstraps the official registries and calls public predicates for all **1,286 blocks / 35,723 states**. [compact-redstone-traits.py](../../tools/registry/compact-redstone-traits.py) drops only properties proven irrelevant to the resulting masks. The resulting [26.3 traits](../../crates/mcguide-core/data/26.3/redstone-traits.json) contain factual booleans and state names; they contain no game implementation, model geometry, textures, or other art.

## Exact connection algorithm

Let `p` be the wire position, `d` a horizontal direction from wire toward neighbor, and `n = p + d`. `conductor` means the game's `isRedstoneConductor`, and `sturdy(face)` means `isFaceSturdy` with its default FULL support type. They are separate predicates.

For each direction, evaluate these branches in order:

1. **Upward:** require `!conductor(p + up)`. The neighbor must be a `TrapDoorBlock`, have a sturdy upper face, or be a hopper. Also require `shouldConnectTo(n + up, null)`. Return `up` if the neighbor's face toward the wire (`opposite(d)`) is sturdy; otherwise return `side`.
2. **Lateral:** if `shouldConnectTo(n, d)`, return `side`.
3. **Downward:** if the neighbor is not a conductor and `shouldConnectTo(n + down, null)`, return `side`.
4. Otherwise return `none`.

The upward branch takes priority. A conductor above the wire disables only upward climbing, not lateral/downward connections. Downward inference does not require the neighboring position to be air: any nonconductor passes that part of the check. Trapdoor eligibility is a class test regardless of `open` or `half`; the actual sturdy side still depends on those properties. Only wire accepts a null-direction connection in the queried 26.3 registry, so diagonal steps connect to wire, not to an arbitrary signal source. These are the predicates in the official methods identified above.

### Straight arms, crosses, and dots

`getConnectionState` first computes actual connections starting from four `none` sides. It saves the input state's dot status before doing so. If the input was a dot and actual connections are still all absent, it returns the dot. Otherwise it captures two booleans from the actual connections: “no north/south connection” and “no east/west connection.” When north/south are absent, it fills missing east/west sides with `side`; when east/west are absent, it fills missing north/south sides with `side`. Those booleans are computed before filling.

Consequences: one actual neighbor gains an opposite arm; zero actual neighbors become a cross when the input was not a dot; a deliberate isolated dot stays a dot. Fresh placement supplies `crossState`, so automatic placement of an isolated wire is a cross. `up` counts as connected during this completion. Explicit side values are a separate MCGuide authoring override, applied after inference; they are not a game placement parameter.

### What accepts lateral connections

| Neighbor | Rule for direction `d` from wire to neighbor |
| --- | --- |
| Redstone wire | Always, including null direction. |
| Repeater | `d` equals its `facing` or the opposite of its `facing`. |
| Observer | `d` equals its `facing`; this is the observer's output side relative to the wire. |
| Comparator | All four horizontal directions; it inherits `DiodeBlock` signal-source behavior and the default connection predicate. |
| Other blocks | Default: signal source and non-null direction. |

The 26.3 classes overriding `isSignalSource` are pressure-plate base, button, daylight detector, detector rail, diode base, jukebox, lectern, lever, lightning rod, observer, powered block, redstone torch, wire, sculk sensor, target, trapped chest, and tripwire hook. Subclasses inherit these predicates, including wall torches and calibrated sculk sensors. These source predicates are independent of current `powered`, `lit`, output strength, item presence, or sensor phase. Ordinary rails, powered rails, activator rails, dispensers, droppers, pistons, and normal chests do not gain wire connection arms merely by accepting power or exposing comparator output. Querying the game predicates avoids maintaining a handwritten block list.

## Trait representation and practical checks

The generated masks have twelve bits, fitting `u16`: conductor; sturdy up/north/east/south/west; connect north/east/south/west/null; trapdoor class. Directional bits always use north/east/south/west order. A block entry is a constant integer, or an object containing alphabetical `properties` plus a `states` map keyed by comma-joined values in that same order. Resolve missing relevant properties using registry defaults before lookup. Hopper eligibility is the explicit block-ID exception in `canSurviveOn`.

Compression retained 262 stateful block entries and 1,024 constants; the compact file is 174,461 bytes. It was checked against every original state, not only defaults. Useful independently queried examples: stone is conductor plus all five sturdy faces (`63`); glass has the same sturdy faces but is not a conductor (`62`); hopper has no exported sturdy faces (`0`) and relies on its special support rule; redstone block has all sturdy faces plus lateral connections but is not a conductor (`1022`). Top slabs support wire from above without becoming conductors; stair and trapdoor support depend on their full state. Therefore renderer model bounds, occlusion flags, “full block” name lists, and generic solidity approximations are insufficient substitutes for the predicates.

## Limits and MCGuide policy

The export uses `EmptyBlockGetter.INSTANCE` at `BlockPos.ZERO`. An additional full-registry audit queried the same states at `(107,71,-202)` with the queried state at the center and stone in every neighboring cell: all 35,723 masks were identical. This supports standard static-state use, but is not proof across all possible block entities, dimensions, data packs, or future versions. In particular, moving-piston and animated shulker-box collision behavior may involve block entities absent from this static guide model. No claim is made to simulate those animations.

MCGuide's proposed behavior is projection of the current logical world: infer omitted directional properties after placeholder resolution, retain explicit directional overrides, and use default `power=0` unless explicitly specified. Resolve guard comparisons against the pre-step world, and infer displayed post-step shapes against the complete resulting world before slicing. These are project authoring decisions; the official evidence above establishes the visual predicates, not an update scheduler or power simulator. Full-state properties such as stairs' `shape` remain authored/defaulted inputs unless MCGuide separately implements their inference.
