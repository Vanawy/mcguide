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
assert.equal(compilation.guide.steps.length, 4);
assert.equal(compilation.diagnostics.length, 0);

const before = select_step(1);
assert.equal(
  before.blocks.find((block) => block.pos.join() === "1,1,0").state.properties
    .axis,
  "x",
);
assert.equal(preview_step(3).blocks.length, 4);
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
console.log(
  "WASM contract passed: guide compilation, replay, thumbnail isolation, stale preview, registry serialization.",
);
