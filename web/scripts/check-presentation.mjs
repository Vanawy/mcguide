import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import vm from "node:vm";
import ts from "typescript";
import {
  stepGroups,
  groupAt,
  stepLabel,
  materialGroups,
} from "../src/guide-presentation.ts";
const change = {
  pos: [0, 0, 0],
  state: { id: "minecraft:stone", properties: {} },
};
const steps = (flags) =>
  flags.map((changes) => ({ added: changes ? [change] : [], removed: [] }));
const combined = stepGroups(
  steps([false, false, true, false, true, false, false]),
  true,
);
assert.deepEqual(combined, [
  { start: 0, end: 2, change: 2 },
  { start: 3, end: 6, change: 4 },
]);
assert.equal(stepLabel(combined[0]), "Steps 1–3");
assert.equal(groupAt(combined, 5), combined[1]);
assert.equal(groupAt(combined, 0).change, 2);
assert.deepEqual(stepGroups(steps([false, false]), true), [
  { start: 0, end: 1, change: 1 },
]);
assert.deepEqual(stepGroups([], true), []);
assert.deepEqual(stepGroups(steps([true, true]), true), [
  { start: 0, end: 0, change: 0 },
  { start: 1, end: 1, change: 1 },
]);
assert.equal(stepGroups(steps([false, true, false]), false).length, 3);
const source = steps([false, true, false]);
const unchanged = structuredClone(source);
stepGroups(source, true);
assert.deepEqual(source, unchanged);
const changes = [
  {
    operation: "add",
    state: {
      id: "minecraft:redstone_wire",
      properties: { power: "12", east: "side" },
    },
    positions: [
      [0, 0, 0],
      [1, 0, 0],
    ],
  },
  {
    operation: "add",
    state: {
      id: "minecraft:redstone_wire",
      properties: { power: "13", east: "none" },
    },
    positions: [[2, 0, 0]],
  },
  {
    operation: "remove",
    state: { id: "minecraft:redstone_wire", properties: { power: "12" } },
    positions: [[3, 0, 0]],
  },
  {
    operation: "add",
    state: { id: "minecraft:oak_stairs", properties: { facing: "north" } },
    positions: [[4, 0, 0]],
  },
  {
    operation: "add",
    state: { id: "minecraft:oak_stairs", properties: { facing: "south" } },
    positions: [[5, 0, 0]],
  },
];
const materials = materialGroups(changes);
assert.equal(materials.length, 3);
assert.equal(materials[0].count, 3);
assert.equal(materials[0].variants[1], changes[1]);
assert.equal(materials[1].operation, "remove");
assert.equal(materials[2].count, 2);
assert.equal(materials[2].variants[1].state.properties.facing, "south");
// Every original step must appear once and original ordering must be preserved.
for (let mask = 0; mask < 256; mask++) {
  const input = steps(Array.from({ length: 8 }, (_, i) => !!(mask & (1 << i))));
  const groups = stepGroups(input, true);
  assert.deepEqual(
    groups.flatMap((group) =>
      Array.from(
        { length: group.end - group.start + 1 },
        (_, i) => group.start + i,
      ),
    ),
    [0, 1, 2, 3, 4, 5, 6, 7],
  );
  for (const group of groups) {
    const changing = input
      .slice(group.start, group.end + 1)
      .filter((step) => step.added.length || step.removed.length);
    assert.ok(
      changing.length <= 1,
      "A displayed step cannot hide two different construction snapshots",
    );
  }
}
console.log(
  "Presentation checks passed: original ranges, leading/trailing/all-instruction groups, toggle restoration, one construction snapshot per group, and material grouping with variant details.",
);

// Render the actual application log function, not a second row implementation.
const code = process.argv.includes("--baseline")
  ? execFileSync("git", ["show", "HEAD:web/src/main.ts"], { encoding: "utf8" })
  : await readFile(new URL("../src/main.ts", import.meta.url), "utf8");
const from = code.indexOf("  function renderLog() {"),
  through = code.indexOf("  function refreshView", from);
assert.ok(
  from >= 0 && through > from,
  "Log integration seam moved; update the harness",
);
function node() {
  let text = "";
  return {
    children: [],
    get textContent() {
      return text + this.children.map((child) => child.textContent).join("");
    },
    set textContent(value) {
      text = value;
      this.children = [];
    },
    append(...children) {
      this.children.push(...children);
    },
    replaceChildren(...children) {
      text = "";
      this.children = children;
    },
  };
}
const elements = new Map(
  ["log-title", "log-description", "change-list"].map((id) => [id, node()]),
);
const prose = (text) => [{ type: "text", text }];
const guide = {
  steps: [
    {
      title: "Prepare the floor",
      title_tokens: prose("Prepare the floor"),
      description_tokens: prose("Keep these preparation instructions."),
      added: [],
      removed: [],
    },
    {
      title: "Lay the wire",
      title_tokens: prose("Lay the wire"),
      description_tokens: prose("Keep the construction instructions too."),
      added: [change],
      removed: [],
    },
  ],
};
const context = vm.createContext({
  guide,
  snapshot: { changes: changes.slice(0, 2) },
  selected: 1,
  presentedSteps: stepGroups(guide.steps, true),
  groupAt,
  materialGroups,
  core: {
    catalog: [
      { id: "minecraft:redstone_wire", label: "Redstone Wire", kind: "block" },
    ],
  },
  assets: {
    text(element, tokens) {
      element.textContent = tokens.map((token) => token.text).join("");
    },
    image: node,
  },
  element: (id) => elements.get(id),
  document: {
    createElement: node,
    createTextNode(value) {
      const result = node();
      result.textContent = value;
      return result;
    },
  },
});
vm.runInContext(
  ts.transpileModule(code.slice(from, through) + "\nrenderLog();", {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText,
  context,
);
const rows = elements.get("change-list").children;
assert.equal(
  rows.length,
  1,
  "Different redstone states must share one instructions material row",
);
assert.ok(rows[0].children[0].textContent.includes("×3"));
rows[0].open = true;
rows[0].ontoggle();
assert.ok(rows[0].children[1].textContent.includes("power=12"));
assert.ok(rows[0].children[1].textContent.includes("power=13"));
assert.ok(
  elements
    .get("log-description")
    .textContent.includes("Keep these preparation instructions."),
);
assert.ok(
  elements
    .get("log-description")
    .textContent.includes("Keep the construction instructions too."),
);
console.log(
  "Application log integration passed: one counted material row, all variant details, and all combined instructions retained.",
);
