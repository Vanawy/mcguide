import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import ts from "typescript";
import { setupPaneResizing } from "../src/pane-resizing.ts";
import { restoreSlicePreferences } from "../src/slice-preferences.ts";

// Recording DOM for boundary interaction/state checks, not a layout renderer.
const nodes = new Map(),
  frames = new Map(),
  mutations = [];
let frame = 0;
function node(id = "") {
  const classes = new Set(),
    attributes = new Map(),
    properties = new Map(),
    captures = new Set();
  const element = {
    id,
    hidden: false,
    dataset: {},
    classList: {
      contains: (name) => classes.has(name),
      add: (name) => classes.add(name),
      remove: (name) => classes.delete(name),
      toggle(name, force) {
        const present = force ?? !classes.has(name);
        if (present) classes.add(name);
        else classes.delete(name);
        return present;
      },
    },
    style: {
      getPropertyValue: (key) => properties.get(key) ?? "",
      setProperty: (key, value) => properties.set(key, value),
    },
    setAttribute: (key, value) => attributes.set(key, value),
    getAttribute: (key) => attributes.get(key),
    focus() {
      document.activeElement = element;
    },
    setPointerCapture: (id) => captures.add(id),
    hasPointerCapture: (id) => captures.has(id),
    releasePointerCapture: (id) => captures.delete(id),
  };
  if (id) nodes.set(id, element);
  return element;
}
const workspace = node("workspace"),
  steps = node("steps-panel"),
  view = node("view"),
  authoring = node("authoring-panels"),
  log = node("build-log"),
  placeholders = node("placeholders-panel");
node("source-panel");
node("log-toggle");
node("placeholder-collapse");
node("view-menu-trigger");
const handles = [];
workspace.append = (element) => handles.push(element);
workspace.querySelector = (selector) =>
  ({
    ".steps-panel": steps,
    ".view-panel": view,
    ".authoring-panels": authoring,
  })[selector];
globalThis.document = {
  body: node(),
  activeElement: null,
  querySelector: () => workspace,
  getElementById: (id) => nodes.get(id),
  createElement: () => node(),
};
globalThis.window = {
  innerWidth: 1440,
  innerHeight: 1000,
  addEventListener() {},
};
globalThis.requestAnimationFrame = (callback) => {
  frames.set(++frame, callback);
  return frame;
};
globalThis.ResizeObserver = class {
  constructor(callback) {
    this.callback = callback;
  }
  observe() {}
};
globalThis.MutationObserver = class {
  constructor(callback) {
    mutations.push(callback);
  }
  observe() {}
};
const css = (name, fallback) =>
  parseFloat(workspace.style.getPropertyValue(name)) || fallback;
const rect = (left, top, width, height) => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
  width,
  height,
});
workspace.getBoundingClientRect = () => rect(0, 60, window.innerWidth, 940);
steps.getBoundingClientRect = () =>
  window.innerWidth <= 650
    ? rect(
        0,
        1000 - css("--steps-height", 190),
        window.innerWidth,
        css("--steps-height", 190),
      )
    : rect(0, 60, css("--steps-width", 244), 940);
view.getBoundingClientRect = () =>
  rect(
    steps.getBoundingClientRect().width,
    60,
    800,
    window.innerWidth <= 650 ? 940 - css("--steps-height", 190) : 940,
  );
authoring.getBoundingClientRect = () =>
  rect(
    window.innerWidth - css("--authoring-width", 390),
    60,
    css("--authoring-width", 390),
    940,
  );
log.getBoundingClientRect = () =>
  rect(
    view.getBoundingClientRect().left,
    1000 - css("--instructions-height", 260),
    800,
    css("--instructions-height", 260),
  );
placeholders.getBoundingClientRect = () =>
  rect(
    authoring.getBoundingClientRect().left,
    1000 - css("--placeholders-height", 376),
    css("--authoring-width", 390),
    css("--placeholders-height", 376),
  );
const flush = () => {
  mutations.forEach((callback) => callback());
  const callbacks = [...frames.values()];
  frames.clear();
  callbacks.forEach((callback) => callback());
};
let persisted = 0;
const saved = {
  stepsWidth: 244,
  authoringWidth: 390,
  instructionsHeight: NaN,
  placeholdersHeight: -5,
};
const panes = setupPaneResizing(saved, () => persisted++);
const [stepHandle, rightHandle, logHandle, placeholderHandle] = handles;
assert.equal(handles.length, 4);
assert.equal(
  persisted,
  0,
  "Restoration does not trigger a write during application initialization",
);
assert.deepEqual(panes.sizes(), { stepsWidth: 244, authoringWidth: 390 });
const key = (handle, key, shiftKey = false) => {
  let prevented = false,
    stopped = false;
  handle.onkeydown({
    key,
    shiftKey,
    preventDefault() {
      prevented = true;
    },
    stopPropagation() {
      stopped = true;
    },
  });
  assert.ok(
    prevented && stopped,
    "Resizing must not also navigate build steps",
  );
};
key(stepHandle, "ArrowRight");
assert.equal(panes.sizes().stepsWidth, 260);
key(rightHandle, "ArrowLeft", true);
assert.equal(
  panes.sizes().authoringWidth,
  438,
  "Left edge grows the right column when moved left",
);
key(logHandle, "ArrowUp");
assert.equal(panes.sizes().instructionsHeight, 276);
key(placeholderHandle, "ArrowUp");
assert.equal(panes.sizes().placeholdersHeight, 392);
key(stepHandle, "End");
key(rightHandle, "End");
assert.ok(
  css("--steps-width") + css("--authoring-width") <= 1140,
  "Keep at least 300px for the viewport",
);
rightHandle.ondblclick();
assert.equal(
  panes.sizes().authoringWidth,
  undefined,
  "Reset returns to responsive defaults",
);
const pointer = (clientX, clientY) => ({
  pointerId: 1,
  button: 0,
  clientX,
  clientY,
  preventDefault() {},
});
const before = panes.sizes();
rightHandle.onpointerdown(pointer(1050, 300));
rightHandle.onpointermove(pointer(850, 300));
assert.ok(panes.sizes().authoringWidth >= 390);
const writes = persisted;
key(rightHandle, "Escape");
assert.deepEqual(panes.sizes(), before, "Escape rolls back the full drag");
assert.equal(persisted, writes);
rightHandle.onpointerdown(pointer(1050, 300));
rightHandle.onpointermove(pointer(1000, 300));
rightHandle.onpointerup(pointer(1000, 300));
assert.equal(persisted, writes + 1, "A completed drag persists exactly once");
logHandle.onpointerdown(pointer(400, 700));
logHandle.onpointermove(pointer(400, 600));
logHandle.onpointercancel();
assert.equal(panes.sizes().instructionsHeight, before.instructionsHeight);
placeholders.classList.add("collapsed");
placeholderHandle.focus();
flush();
assert.equal(placeholderHandle.hidden, true);
assert.equal(
  rightHandle.hidden,
  false,
  "Source still keeps the authoring dock open",
);
assert.equal(document.activeElement.id, "placeholder-collapse");
workspace.classList.add("source-hidden");
workspace.classList.add("placeholders-open");
flush();
assert.equal(
  rightHandle.hidden,
  true,
  "A collapsed placeholder header must not reserve a full column",
);
const retainedWidth = panes.sizes().authoringWidth;
placeholders.classList.remove("collapsed");
flush();
assert.equal(
  rightHandle.hidden,
  false,
  "Expanding restores the authoring dock",
);
assert.equal(
  panes.sizes().authoringWidth,
  retainedWidth,
  "Collapse preserves the requested dock width",
);
placeholders.hidden = true;
workspace.classList.remove("placeholders-open");
flush();
assert.equal(rightHandle.hidden, true);
window.innerWidth = 390;
flush();
assert.equal(stepHandle.getAttribute("aria-orientation"), "horizontal");
key(stepHandle, "ArrowUp");
assert.equal(panes.sizes().stepsHeight, 206);
assert.ok(css("--authoring-width") <= 366, "Overlay fits a narrow screen");
workspace.classList.add("placeholders-open");
placeholders.hidden = false;
flush();
assert.equal(rightHandle.hidden, false);
assert.equal(
  rightHandle.style.position,
  "fixed",
  "Overlay boundary stays with the fixed pane while the workspace scrolls",
);
assert.equal(
  panes.sizes().stepsWidth,
  before.stepsWidth,
  "Mobile height does not overwrite desktop width",
);
window.innerWidth = 1440;
flush();
assert.equal(stepHandle.getAttribute("aria-orientation"), "vertical");
assert.equal(rightHandle.style.position, "absolute");
assert.equal(
  saved.stepsWidth,
  244,
  "Never mutate the recalled preferences object",
);

// Reproduce the cross-component bug at the actual main.ts call site: slice
// bindings must coexist with resize boundaries before a preferences reload.
// Execute production source, not a duplicate implementation of those bindings.
const mainSource = await readFile(
  new URL("../src/main.ts", import.meta.url),
  "utf8",
);
function section(start, end) {
  const first = mainSource.indexOf(start),
    last = mainSource.indexOf(end, first);
  assert.ok(
    first >= 0 && last > first,
    "Startup/slice integration test source seam moved; update the harness",
  );
  return mainSource.slice(first, last);
}
const restore = section("  let { ranges, axis } =", "  let validationTimer");
const sliceBindings = section(
  "  function updateSliceInputs() {",
  '  element("slice-button").onclick',
);
const slicePanel = node("slice-panel");
const axisButtons = [0, 1, 2].map((axis) => {
  const button = node();
  button.dataset.axis = String(axis);
  return button;
});
for (const id of [
  "slice-enabled",
  "slice-min",
  "slice-max",
  "slice-min-range",
  "slice-max-range",
  "slice-summary",
  "slice-reset",
])
  node(id);
slicePanel.querySelectorAll = () => axisButtons;
document.querySelectorAll = (selector) => {
  assert.equal(selector, "[data-axis]");
  return [...axisButtons, ...handles].filter(
    (element) => element.dataset.axis !== undefined,
  );
};
function startSlices(preferences) {
  const context = vm.createContext({
    document,
    preferences,
    restoreSlicePreferences,
    element: (id) => nodes.get(id),
    refreshView() {},
  });
  vm.runInContext(
    ts.transpileModule(
      `${restore}\n${sliceBindings}\nglobalThis.sliceSession = { refresh: updateSliceInputs, preferences: () => ({ axis, ranges }) };`,
      {
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.None,
        },
      },
    ).outputText,
    context,
  );
  return context.sliceSession;
}
const session = startSlices({ axis: 1, ranges: [null, null, null] });
// Pointer release can dispatch a click. A thrown click handler does not undo
// state changes; the scheduled preferences write still sees that state.
let clickError;
try {
  rightHandle.onclick?.();
} catch (error) {
  clickError = error;
}
assert.equal(
  clickError,
  undefined,
  "Resize clicks must not invoke slice input handlers",
);
assert.equal(
  session.preferences().axis,
  1,
  "A resize click must leave the active slice axis unchanged before saving",
);
const persistedSlices = structuredClone(session.preferences());
const restored = startSlices(persistedSlices);
assert.doesNotThrow(
  () => restored.refresh(),
  `Reload after resizing must populate slices and finish startup. Click error: ${clickError}`,
);
assert.equal(
  restored.preferences().axis,
  1,
  "Resizing must not change the slice axis",
);
const affectedProfile = startSlices({ axis: NaN, ranges: [null, null, null] });
assert.doesNotThrow(
  () => affectedProfile.refresh(),
  "Previously saved invalid axes must recover on refresh without clearing the guide draft",
);
assert.equal(affectedProfile.preferences().axis, 1);
for (const axis of [undefined, null, "x", "1", -1, 3, 1.5, Infinity]) {
  const recovered = startSlices({ axis, ranges: [null, null, null] });
  assert.doesNotThrow(() => recovered.refresh());
  assert.equal(recovered.preferences().axis, 1);
}
const validSlices = { axis: 2, ranges: [[-4, 9], null, [2, 2]] };
const validSession = startSlices(validSlices);
validSession.refresh();
assert.deepEqual(
  structuredClone(validSession.preferences()),
  validSlices,
  "Retain valid slice settings",
);
assert.deepEqual(
  restoreSlicePreferences({ axis: 0, ranges: [[-2, 2], [4, 1], [1]] }),
  { axis: 0, ranges: [[-2, 2], null, null] },
);
for (const ranges of [undefined, null, {}, "invalid"]) {
  const recovered = startSlices({ axis: 1, ranges });
  assert.doesNotThrow(() => recovered.refresh());
  assert.deepEqual(recovered.preferences().ranges, [null, null, null]);
}
const interactiveSlices = startSlices({ axis: 1, ranges: [null, null, null] });
axisButtons[2].onclick();
assert.equal(
  interactiveSlices.preferences().axis,
  2,
  "Slice buttons remain functional after scoping",
);
console.log(
  "Pane checks passed: keyboard, drag/cancel/reset, persistence, collapse visibility, responsive sizing, viewport minimums, resize/slice selector isolation, and saved slice recovery (recording DOM; no rendered verification).",
);
