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
