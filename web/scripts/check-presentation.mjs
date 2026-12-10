import assert from "node:assert/strict";
import { stepSliceLimits } from "../src/slice-state.ts";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import ts from "typescript";
import {
  stepGroups,
  groupAt,
  stepLabel,
  unitLabel,
} from "../src/guide-presentation.ts";
import {
  initSync,
  load_source,
  select_step,
} from "../src/generated/mcguide_wasm.js";
initSync({
  module: await readFile(
    new URL("../src/generated/mcguide_wasm_bg.wasm", import.meta.url),
  ),
});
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
// Feed the DOM renderer a production Rust summary, rather than a JS aggregation.
assert.ok(
  load_source(
    "mcguide 2\nminecraft: 26.3\nbegin\n+ redstone_wire[power=12] @ 0,0,0;1,0,0\n+ redstone_wire[power=13] @ 2,0,0\nend",
  ).guide,
);
const materialSnapshot = select_step(0);
assert.equal(materialSnapshot.changes.length, 1);
assert.equal(materialSnapshot.changes[0].count, 3);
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
  "Presentation checks passed: original ranges, leading/trailing/all-instruction groups, one construction snapshot per group, and Rust material grouping with variant details.",
);

// Render the actual application log function, not a second row implementation.
const code = await readFile(new URL("../src/main.ts", import.meta.url), "utf8");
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
  unitLabel,
  guide,
  snapshot: materialSnapshot,
  selected: 1,
  presentedSteps: stepGroups(guide.steps, true),
  groupAt,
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
// Only the flagged original member is labeled inside a mixed combined card.
guide.steps[0].exclude_materials = true;
vm.runInContext("renderLog();", context);
assert.ok(
  elements.get("log-description").textContent.includes("Materials excluded"),
);
assert.ok(
  !elements.get("log-title").textContent.includes("Materials excluded"),
);
guide.steps[1].exclude_materials = true;
vm.runInContext("renderLog();", context);
assert.ok(
  elements.get("log-title").textContent.includes("Step 2 · Materials excluded"),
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

// Exercise the actual selection and toggle handlers. Pure group descriptors alone
// cannot catch replacing a restored note position with its construction step.
function section(start, end) {
  const first = code.indexOf(start),
    last = code.indexOf(end, first);
  assert.ok(first >= 0 && last > first, "Selection integration seam moved");
  return code.slice(first, last);
}
function selectionSession(combineSteps = false, restored = 0) {
  let savedDraft;
  const nodes = new Map();
  const context = vm.createContext({
    unitLabel,
    guide: { steps: steps([false, true, false]) },
    selected: restored,
    navigationTarget: restored,
    selectionEpoch: 0,
    snapshot: null,
    choices: {},
    combineSteps,
    presentedSteps: stepGroups(steps([false, true, false]), combineSteps),
    source: "source",
    lastValid: "source",
    savedSource: "source",
    filename: "guide.mcguide",
    workspaceId: "presentation",
    inspection: {},
    limits: [
      [0, 0],
      [0, 0],
      [0, 0],
    ],
    stepLimits: stepSliceLimits(null),
    stepSliceLimits,
    sliceControls: { setStepLimits() {} },
    viewport: { inspection() {} },
    validationPending: false,
    core: { select: async (step, choices) => ({ step, choices }) },
    groupAt,
    stepLabel,
    stepGroups,
    element(id) {
      if (!nodes.has(id)) nodes.set(id, { style: {}, setAttribute() {} });
      return nodes.get(id);
    },
    document: { querySelectorAll: () => [] },
    reader: { clearReference() {} },
    editor: { reveal() {} },
    renderLog() {},
    refreshView() {},
    persistPreferences() {},
    reportError(error) {
      throw error;
    },
    drafts: {
      write: async (draft) => {
        savedDraft = draft;
      },
    },
  });
  vm.runInContext(
    ts.transpileModule(
      `
    function renderSteps() { presentedSteps = stepGroups(guide.steps, combineSteps); }
    ${section("  function persistDraft()", "  function persistPreferences() {")}
    ${section("  async function select(", "  function navigateStep(")}
    ${section('  element("combine-steps").onclick =', "  function toggleInstructions() {")}
    globalThis.session = {
      select,
      toggle: () => element("combine-steps").onclick(),
      state: () => ({ selected, navigationTarget, snapshot }),
      choices: value => { choices = value; },
    };
  `,
      { compilerOptions: { target: ts.ScriptTarget.ES2022 } },
    ).outputText,
    context,
  );
  return { ...context.session, context, saved: () => savedDraft };
}
const settle = () => new Promise(setImmediate);
const selection = selectionSession();
await selection.select(0);
selection.toggle();
await settle();
assert.equal(selection.state().selected, 1);
assert.equal(selection.state().navigationTarget, 0);
assert.equal(
  selection.saved().step,
  0,
  "Recovery stores the underlying source step",
);
selection.toggle();
await settle();
assert.equal(
  selection.state().selected,
  0,
  "Off/on/off restores leading instructions",
);
await selection.select(2);
selection.toggle();
await settle();
assert.equal(selection.state().selected, 1);
assert.equal(
  selection.saved().step,
  2,
  "Trailing instruction position is retained",
);
selection.toggle();
await settle();
assert.equal(selection.state().selected, 2);
const restored = selectionSession(true, 0);
await restored.select(0);
assert.equal(restored.saved().step, 0);
restored.toggle();
await settle();
assert.equal(
  restored.state().selected,
  0,
  "Combined recovery preserves a saved instruction position",
);

// A late worker result must not restore a superseded step or reader mapping.
const racing = selectionSession(),
  requests = [];
racing.context.core.select = (step, choices) =>
  new Promise((resolve) => requests.push({ step, choices, resolve }));
const first = racing.select(0),
  second = racing.select(1);
requests[1].resolve({ step: 1, choices: requests[1].choices });
await second;
requests[0].resolve({ step: 0, choices: requests[0].choices });
await first;
assert.equal(racing.state().selected, 1);
const pending = racing.select(2),
  newChoices = { "placeholder:roof": { kind: "none" } };
racing.choices(newChoices);
requests[2].resolve({ step: 2, choices: requests[2].choices });
await settle();
assert.equal(
  requests[3].choices,
  newChoices,
  "Pending selection retries against current choices",
);
requests[3].resolve({ step: 2, choices: newChoices });
await pending;
assert.equal(racing.state().snapshot.choices, newChoices);
console.log(
  "Selection integration passed: toggle/recovery positions, trailing notes, stale navigation, and changed-choice races.",
);
