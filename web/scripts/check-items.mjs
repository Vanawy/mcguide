import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  initSync,
  load_source,
  load_with_budget,
  select_reader_step,
  preview_reader_step,
  resource_counts,
} from "../src/generated/mcguide_wasm.js";
import { stepGroups } from "../src/guide-presentation.ts";
initSync({
  module: await readFile(
    new URL("../src/generated/mcguide_wasm_bg.wasm", import.meta.url),
  ),
});
const demo = await readFile(
  new URL("../../examples/items.mcguide", import.meta.url),
  "utf8",
);
const result = load_source(demo);
assert.ok(result.guide, JSON.stringify(result.diagnostics));
assert.equal(result.operations, "34");
assert.equal(
  stepGroups(result.guide.steps, true).length,
  5,
  "Item-only steps must retain their construction snapshots",
);
const third = select_reader_step(2, {});
assert.equal(third.blocks.length, 18);
assert.equal(
  third.markers.find(
    (i) => i.id === "minecraft:water_bucket" && i.pos.join() === "0,0,0",
  ).quantity,
  4,
);
assert.equal(
  third.markers_added.reduce((n, i) => n + i.quantity, 0),
  7,
);
assert.equal(
  resource_counts({}, true).rows.find((r) => r.id === "minecraft:water_bucket")
    .quantity,
  6,
);
assert.equal(
  resource_counts({}, false).rows.find((r) => r.id === "minecraft:water_bucket")
    .quantity,
  6,
);
preview_reader_step(4, {});
assert.deepEqual(select_reader_step(2, {}), third);
const fourth = select_reader_step(3, {});
assert.equal(
  fourth.markers.find(
    (i) => i.id === "minecraft:water_bucket" && i.pos.join() === "0,0,0",
  ).quantity,
  2,
);
assert.equal(
  fourth.markers_removed.reduce((n, i) => n + i.quantity, 0),
  5,
);
assert.deepEqual(fourth.blocks, third.blocks);
assert.equal(
  load_source(
    demo.replace("- item water_bucket * 2", "- item water_bucket * 20"),
  ).guide,
  null,
);
assert.deepEqual(
  select_reader_step(3, {}),
  fourth,
  "Rejected item edits retain the last valid world",
);
const mixed = load_source(
  "mcguide 2\nminecraft: 26.3\nbegin\n+ stone @ 0,0,0\n+ item stone * 20 @ 0,0,0\nend",
);
assert.ok(mixed.guide);
assert.deepEqual(
  resource_counts({}, true).rows.map((r) => [r.kind, r.id, r.quantity]),
  [
    ["block", "minecraft:stone", 1],
    ["item", "minecraft:stone", 20],
  ],
);
assert.equal(
  select_reader_step(0, {}).changes.find((r) => r.kind === "item").count,
  20,
);
const large =
  "mcguide 2\nminecraft: 26.3\nbegin\n+ item bucket * 9007199254740991 @ 0,0,0\nend";
assert.equal(load_source(large).guide, null);
assert.ok(load_with_budget(large, Number.MAX_SAFE_INTEGER).guide);
assert.equal(
  select_reader_step(0, {}).markers[0].quantity,
  Number.MAX_SAFE_INTEGER,
);
assert.equal(
  resource_counts({}, true).rows[0].quantity,
  Number.MAX_SAFE_INTEGER,
);
console.log(
  "Guide-item WASM integration passed: quantities, co-location, item-only grouping, exact reverse replay, stale worlds, resource units, and safe-integer transport.",
);
