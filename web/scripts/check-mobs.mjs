import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  initSync,
  load_source,
  select_reader_step,
  preview_reader_step,
  resource_counts,
  catalog,
} from "../src/generated/mcguide_wasm.js";
import { stepGroups } from "../src/guide-presentation.ts";
initSync({
  module: await readFile(
    new URL("../src/generated/mcguide_wasm_bg.wasm", import.meta.url),
  ),
});
const source = await readFile(
  new URL("../../examples/mobs.mcguide", import.meta.url),
  "utf8",
);
const result = load_source(source);
assert.ok(result.guide, JSON.stringify(result.diagnostics));
assert.equal(result.diagnostics.length, 0);
assert.equal(stepGroups(result.guide.steps, true).length, 4);
const first = select_reader_step(0, {});
assert.equal(
  first.markers.find((m) => m.id === "minecraft:cod" && m.kind === "item")
    .quantity,
  2,
);
assert.equal(
  first.markers.find((m) => m.id === "minecraft:cod" && m.kind === "mob")
    .quantity,
  3,
);
const third = select_reader_step(2, {});
assert.equal(
  third.markers.find(
    (m) => m.id === "minecraft:villager" && m.pos.join() === "0,0,0",
  ).quantity,
  1,
);
assert.equal(third.markers_removed[0].kind, "mob");
preview_reader_step(3, {});
assert.deepEqual(select_reader_step(2, {}), third);
assert.equal(
  resource_counts({}, true).rows.find(
    (r) => r.id === "minecraft:villager" && r.kind === "mob",
  ).quantity,
  4,
);
assert.equal(
  resource_counts({}, false).rows.find(
    (r) => r.id === "minecraft:villager" && r.kind === "mob",
  ).quantity,
  2,
);
assert.equal(
  resource_counts({}, true).rows.filter((r) => r.id === "minecraft:cod").length,
  2,
);
assert.ok(
  catalog().some(
    (entry) => entry.kind === "mob" && entry.id === "minecraft:villager",
  ),
);
assert.equal(
  load_source(source.replace("+ mob cow", "+ mob armor_stand")).guide,
  null,
);
assert.deepEqual(select_reader_step(2, {}), third);
assert.ok(
  load_source(
    "mcguide 2\nminecraft: 26.3\nbegin\n+ mob villager * 100001 @ 0,0,0\nend",
  ).diagnostics.some((d) => d.code === "operation-budget"),
);
console.log(
  "Mob WASM integration passed: type registry, distinct shared IDs, quantities/replay, item-only grouping, resources and rejected-edit isolation.",
);
