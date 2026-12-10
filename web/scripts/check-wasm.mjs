import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  initSync,
  load_source,
  select_step,
  preview_step,
  catalog,
  block_properties,
  parse_text,
  load_with_budget,
  migrate_source,
  normalize_block,
  resource_counts,
  resolve_connections,
} from "../src/generated/mcguide_wasm.js";

initSync({
  module: await readFile(
    new URL("../src/generated/mcguide_wasm_bg.wasm", import.meta.url),
  ),
});
const source = await readFile(
  new URL(
    "../../.agents/skills/mcguide/assets/example.mcguide",
    import.meta.url,
  ),
  "utf8",
);
const compilation = load_source(source);
assert.equal(compilation.guide.steps.length, 5);
assert.equal(compilation.diagnostics.length, 0);

const before = select_step(1);
assert.equal(
  before.blocks.find((block) => block.pos.join() === "1,1,0").state.properties
    .axis,
  "x",
);
const lastPreview = preview_step(4);
assert.equal(lastPreview.blocks.length, 4);
assert.ok(lastPreview.markers.some((marker) => marker.kind === "mob" && marker.id === "minecraft:villager" && marker.quantity === 1));
assert.deepEqual(
  select_step(1),
  before,
  "Thumbnail capture must preserve selection/state",
);

const invalid = load_source(source.replace("+ stone @", "+ redstoen @"));
assert.equal(invalid.guide, null);
assert.equal(invalid.diagnostics[0].code, "block-state");
assert.deepEqual(
  select_step(1),
  before,
  "Invalid source must preserve the previous world",
);
assert.deepEqual(block_properties("oak_log").axis, ["x", "y", "z"]);
assert.ok(
  catalog().some(
    (entry) => entry.id === "minecraft:redstone" && entry.kind === "item",
  ),
);
assert.equal(parse_text("[redstone]")[0].label, "Redstone");
const v2 =
  "mcguide 2\nminecraft: 26.3\nname: test\nbegin\ndescription: Inspect @0,0,0.\n+ placeholder:roof @ 0,0,0..2,0,0\nend";
const next = load_with_budget(v2, 100000);
assert.equal(next.guide.version, 2);
assert.equal(next.operations, "3");
assert.deepEqual(next.guide.placeholders, ["placeholder:roof"]);
assert.equal(
  next.guide.steps[0].description_tokens.filter((t) => t.type === "coordinate")
    .length,
  1,
);
assert.equal(select_step(0).blocks.length, 3);
const stone = normalize_block({ id: "minecraft:stone", properties: {} });
assert.equal(
  resource_counts({ "placeholder:roof": { kind: "block", state: stone } }, true)
    .rows[0].quantity,
  3,
);
assert.equal(
  resource_counts({ "placeholder:roof": { kind: "none" } }, true).rows.length,
  0,
);
const limited = load_with_budget(v2, 2);
assert.equal(limited.guide, null);
assert.equal(select_step(0).blocks.length, 3);
const migration = migrate_source(
  "mcguide 1\nminecraft: 26.3\nbegin\ndescription: @1,2,3\nend",
  100000,
);
assert.ok(migration.source.includes("\\@1,2,3"));
assert.equal(
  select_step(0).blocks.length,
  3,
  "Nonmutating migration must preserve active world",
);
console.log(
  "WASM contract passed: guide compilation, replay, thumbnail isolation, stale preview, registry serialization, v2 ranges/placeholders/resources/budgets/migration.",
);

const wireGuide = load_source(
  "mcguide 2\nminecraft: 26.3\nbegin\n+ redstone_wire @ 0,0,0;0,0,-1\n+ redstone_wire[power=15] @ 1,0,0\nend\nbegin\n- redstone_wire @ 0,0,0;0,0,-1\nend",
);
assert.ok(wireGuide.guide);
const logical = select_step(0);
const projected = resolve_connections(logical);
const origin = projected.blocks.find((block) =>
  block.pos.every((coordinate) => coordinate === 0),
);
assert.equal(origin.state.properties.north, "side");
assert.equal(origin.state.properties.east, "side");
assert.equal(origin.state.properties.south, "none");
assert.equal(origin.state.properties.west, "none");
assert.equal(origin.state.properties.power, "0");
assert.equal(
  projected.blocks.find((block) => block.pos[0] === 1).state.properties.power,
  "15",
);
const after = resolve_connections(select_step(1));
assert.equal(
  after.removed.find((block) => block.pos[2] === 0).state.properties.north,
  "side",
);
assert.equal(after.blocks[0].state.properties.west, "side");
assert.deepEqual(
  select_step(0).blocks,
  logical.blocks,
  "Projection cannot corrupt reverse replay or explicitness",
);
assert.equal("north" in logical.blocks[0].state.properties, false);
console.log(
  "Redstone WASM projection passed: full-scene connections, explicit power, prior-state ghosts, and logical reverse-replay retention.",
);
