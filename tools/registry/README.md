# Redstone traits

`ExportRedstoneTraits.java` queries the pinned client's public registry predicates
for every blockstate. It exports factual conductor/support/connection flags, not
game source, art, or models. The compact table retains only state properties whose
values affect those flags. The compressor verifies equivalence for every exported
state before writing the result.

Use a Java toolchain compatible with the pinned client and a classpath containing
that client and its launcher libraries. Keep the client, libraries, classpath, raw
export, and compiled helper in an ignored/local tools directory. For example:

```sh
javac -cp "$MCGUIDE_GAME_CLASSPATH" -d .tools/redstone-traits tools/registry/ExportRedstoneTraits.java
java -cp ".tools/redstone-traits:$MCGUIDE_GAME_CLASSPATH" ExportRedstoneTraits .tools/raw-traits.json
python tools/registry/compact-redstone-traits.py .tools/raw-traits.json CLIENT_SHA1 crates/mcguide-core/data/26.3/redstone-traits.json
```

Replace `CLIENT_SHA1` with the verified official client's SHA-1 from Mojang's
version metadata. The committed table records version/hash and bit meanings.
For 26.3 it represents 1,286 blocks and 35,723 states. See
[the derivation and limitations](../../docs/research/redstone-connections.md).
The static table does not represent animated block-entity collision shapes.


## Mob types

`ExportMobTypes.java` joins public `EntityTypes` fields to the entity registry,
classifying each concrete generic entity class with `Mob.class.isAssignableFrom`.
It asserts coverage for every registered entity type and never constructs a
world. This includes villagers/bosses and excludes players, armor stands, dropped
items, and projectiles. `EntityType.getBaseClass()` is unsuitable in Java 26.3;
it returns the general Entity class. Categories/attributes also do not identify
exactly the Mob hierarchy.

Use the same pinned Java toolchain/client-library classpath convention as above:

```sh
javac -cp "$MCGUIDE_GAME_CLASSPATH" -d .tools/mob-types tools/registry/ExportMobTypes.java
java -cp ".tools/mob-types:$MCGUIDE_GAME_CLASSPATH" ExportMobTypes .tools/raw-mobs.json
python tools/registry/compact-mob-types.py .tools/raw-mobs.json CLIENT_JAR crates/mcguide-core/data/26.3/mobs.json
```

Replace `CLIENT_JAR` with the local Java 26.3 client path. The compactor verifies
the version and canonical unique IDs, writes the sorted short-ID array consumed
by Rust, and records the client/vendored SHA-256 and classification counts in
`sources.json`. The current export classifies 161 entity types and contains 90
mobs. These are registry facts; textures, model assets, client classes, compiled
helpers, and raw exports remain local/ignored. Upgrade the pinned data and
validation together if the game target changes.
