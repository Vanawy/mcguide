import assert from "node:assert/strict";
import * as THREE from "three";
import { createSliceGizmo } from "../src/slice-gizmo.ts";
import {
  sliceView,
  newInspection,
  restoreInspection,
  fitRanges,
  moveBoundary,
  recoverInspection,
  saveInspection,
} from "../src/slice-state.ts";

const limits = [
  [-4, 8],
  [-2, 5],
  [0, 10],
];
const full = [null, null, null];
const guideBounds = [
  [-4, 10],
  [-5, 126],
  [-16, 9],
];
const deckBounds = [
  [5, 10],
  [-5, -5],
  [5, 9],
];
assert.deepEqual(
  sliceView(full, guideBounds, deckBounds),
  {
    ranges: deckBounds,
    limits: deckBounds,
  },
  "An uncut early step does not include future guide space",
);
const cutDeck = moveBoundary(full, guideBounds, 0, 0, 7, deckBounds);
assert.deepEqual(cutDeck, [[7, 10], null, null]);
assert.deepEqual(
  sliceView(cutDeck, guideBounds, deckBounds).ranges[0],
  [7, 10],
);
assert.deepEqual(
  sliceView(cutDeck, guideBounds, [
    [-4, 10],
    [-5, 126],
    [-16, 9],
  ]).ranges[0],
  [7, 10],
  "An explicit cut survives a later step with larger bounds",
);
const restoredDeck = moveBoundary(cutDeck, guideBounds, 0, 0, 5, deckBounds);
assert.deepEqual(
  restoredDeck,
  full,
  "Returning to the current step edge clears that cut",
);
const upperCut = moveBoundary(full, guideBounds, 0, 1, 8, deckBounds);
assert.deepEqual(
  upperCut,
  [[-4, 8], null, null],
  "An untouched endpoint stays unrestricted for future steps",
);
assert.deepEqual(
  sliceView(upperCut, guideBounds, deckBounds).ranges[0],
  [5, 8],
);
const absentCut = [[2, 3], null, null];
assert.deepEqual(
  sliceView(absentCut, guideBounds, deckBounds).ranges[0],
  [2, 3],
  "Cuts outside the selected step remain truthful and editable, rather than silently moving",
);
assert.deepEqual(
  absentCut,
  [[2, 3], null, null],
  "Display projection does not rewrite saved cuts",
);
assert.deepEqual(
  moveBoundary(full, guideBounds, 1, 1, 126, deckBounds),
  full,
  "A single-layer step cannot accidentally edit a distant future boundary",
);

const scene = new THREE.Scene();
const gizmo = createSliceGizmo(scene, ["#b42332", "#286140", "#245fa5"]);
const camera = new THREE.OrthographicCamera(-4, 4, 4, -4, 0.1, 100);
camera.position.z = 10;
camera.updateMatrixWorld(true);
const box = new THREE.Box3(
  new THREE.Vector3(-2.5, -1.5, -3.5),
  new THREE.Vector3(3.5, 2.5, 4.5),
);
gizmo.visible(true);
gizmo.frame(box, camera, 600);
const root = scene.children[0];
const frame = root.children.find(
  (object) => object.material instanceof THREE.LineDashedMaterial,
);
const cubes = root.children.filter((object) => object instanceof THREE.Mesh);
assert.equal(
  cubes.length,
  6,
  "Six grips are actual cube geometry, not floating labels",
);
assert.equal(
  frame.geometry.attributes.position.count,
  24,
  "Twelve bounding edges are visible before interaction",
);
const drawnBounds = new THREE.Box3().setFromBufferAttribute(
  frame.geometry.attributes.position,
);
assert.ok(
  drawnBounds.equals(box),
  "The frame follows whole-cell boundaries, including negative positions",
);
assert.ok(frame.material.transparent && frame.material.gapSize > 0);
assert.equal(
  root.children.filter(
    (object) => object instanceof THREE.LineSegments && !cubes.includes(object),
  ).length,
  7,
  "The frame has colored dashes and six stems; no white underlay fills its gaps",
);
gizmo.grip(0, 0, box.min, new THREE.Vector2(400, 300), 800, 600, camera, false);
assert.ok(
  Math.abs(cubes[0].scale.x - (8 / 600) * 14) < 1e-8,
  "Cube grips retain a screen-space size",
);
gizmo.frame(box, camera, 600, { axis: 1, side: 1 });
const face = root.children.find((object) => object instanceof THREE.LineLoop);
assert.equal(face.visible, true);
for (let vertex = 0; vertex < 4; vertex++)
  assert.equal(face.geometry.attributes.position.getY(vertex), box.max.y);
gizmo.dispose();
assert.equal(scene.children.length, 0);
for (const axis of [0, 1, 2]) {
  let ranges = moveBoundary(full, limits, axis, 0, limits[axis][0] + 1);
  assert.deepEqual(ranges[axis], [limits[axis][0] + 1, limits[axis][1]]);
  ranges = moveBoundary(ranges, limits, axis, 1, -999);
  assert.deepEqual(
    ranges[axis],
    [limits[axis][0] + 1, limits[axis][0] + 1],
    "Max stops at Min",
  );
  ranges = moveBoundary(ranges, limits, axis, 0, 999);
  assert.deepEqual(
    ranges[axis],
    [limits[axis][0] + 1, limits[axis][0] + 1],
    "Min never pushes Max",
  );
  ranges = moveBoundary(ranges, limits, axis, 0, -999);
  assert.equal(ranges[axis][0], limits[axis][0]);
  ranges = moveBoundary(ranges, limits, axis, 1, 999);
  assert.equal(
    ranges[axis],
    null,
    "Restored full bounds normalize to unlimited",
  );
}
assert.deepEqual(
  full,
  [null, null, null],
  "Editing never mutates prior state (drag cancellation uses it)",
);
assert.deepEqual(
  fitRanges(
    [
      [-10, -5],
      [2, 9],
      [4, 4],
    ],
    limits,
  ),
  [
    [-4, -4],
    [2, 5],
    [4, 4],
  ],
);
for (const invalid of [NaN, Infinity, 1.5, Number.MAX_SAFE_INTEGER + 1])
  assert.deepEqual(moveBoundary(full, limits, 1, 0, invalid), full);
for (const invalid of [undefined, null, "invalid", 3, []])
  assert.deepEqual(restoreInspection(invalid), newInspection());
const damaged = restoreInspection({
  ranges: [[-3, 5], [4, 1], [1]],
  outsideOpacity: 200,
  tool: "broken",
  propertiesOpen: "true",
});
assert.deepEqual(damaged.ranges, [[-3, 5], null, null]);
assert.equal(damaged.outsideOpacity, 100);
assert.equal(damaged.tool, "navigation");
assert.equal(damaged.propertiesOpen, false);

function storage() {
  const entries = new Map();
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
  };
}
const first = storage(),
  second = storage();
const inspection = {
  ...newInspection(),
  tool: "slices",
  outsideOpacity: 35,
  ranges: [[-2, 3], null, null],
  propertiesOpen: true,
  slicesVisited: true,
};
globalThis.sessionStorage = first;
assert.equal(saveInspection("guide-a", inspection), true);
assert.deepEqual(recoverInspection("guide-a", null), inspection);
assert.deepEqual(
  recoverInspection("guide-b", null),
  newInspection(),
  "Another guide cannot inherit the prior guide's ranges",
);
globalThis.sessionStorage = second;
assert.deepEqual(
  recoverInspection("guide-a", null),
  newInspection(),
  "Another tab does not inherit the session record",
);
globalThis.sessionStorage = first;
assert.deepEqual(
  recoverInspection("guide-a", null),
  inspection,
  "Refresh recovers the first tab's settings",
);
globalThis.sessionStorage = {
  getItem() {
    throw Error("Denied");
  },
  setItem() {
    throw Error("Denied");
  },
};
assert.equal(saveInspection("guide-a", inspection), false);
assert.deepEqual(
  recoverInspection("guide-a", inspection),
  inspection,
  "Draft fallback works when sessionStorage is denied",
);
console.log(
  "Slice state checks passed: bounds, endpoint independence, one-layer selection, recovery validation, tab/guide isolation, and denied-storage fallback.",
);
