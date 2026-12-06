import assert from "node:assert/strict";
import * as THREE from "three";
import { createSignedViewHelper, createSceneAxes } from "../src/orientation.ts";

// Exercise the real Three.js adapter without pretending this is a GPU/browser
// check. A recording 2D context verifies endpoint labels; Three projects axes.
const canvas = () => {
  const context = {
    labels: [],
    beginPath() {},
    arc() {},
    closePath() {},
    fill() {},
    stroke() {},
    fillText(text) {
      this.labels.push(text);
    },
  };
  return {
    width: 0,
    height: 0,
    offsetWidth: 128,
    offsetHeight: 128,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 128, height: 128 }),
    getContext: () => context,
    context,
  };
};
globalThis.document = {
  createElement(tag) {
    if (tag === "canvas") return canvas();
    return { style: {}, hidden: false, setAttribute() {}, remove() {} };
  },
  createElementNS(_ns, tag) {
    return this.createElement(tag);
  },
};
const colors = ["#b42332", "#286140", "#245fa5"];
function checkGizmo(camera) {
  const gizmo = createSignedViewHelper(camera, canvas(), colors);
  const endpoints = gizmo.children.filter(
    (child) => child instanceof THREE.Sprite,
  );
  assert.equal(endpoints.length, 6);
  const textures = new Set();
  for (const endpoint of endpoints) {
    const coords = endpoint.position.toArray(),
      axis = coords.findIndex((value) => value !== 0);
    const expected = `${coords[axis] < 0 ? "−" : "+"}${"XYZ"[axis]}`;
    assert.deepEqual(endpoint.material.map.image.context.labels, [expected]);
    assert.equal(endpoint.material.opacity, 1, "Both signs must be readable");
    textures.add(endpoint.material.map);
  }
  assert.equal(textures.size, 6);
  let disposed = 0;
  textures.forEach((texture) =>
    texture.addEventListener("dispose", () => disposed++),
  );
  gizmo.dispose();
  assert.equal(disposed, 6);
}
checkGizmo(new THREE.PerspectiveCamera());
checkGizmo(new THREE.OrthographicCamera());

for (const direction of [
  new THREE.Vector3(0, 0, 1),
  new THREE.Vector3(-1, 0, 0),
]) {
  const previous = new THREE.PerspectiveCamera(42, 4 / 3, 0.05, 1000);
  previous.position.set(9, 8, 12);
  previous.lookAt(0, 0, 0);
  previous.updateMatrixWorld();
  const gizmo = createSignedViewHelper(previous, canvas(), colors);
  // Model only renderer matrix updates; no pixels or GPU output are asserted.
  gizmo.render({
    clearDepth() {},
    getViewport(value) {
      value.set(0, 0, 128, 128);
    },
    setViewport() {},
    render(scene, camera) {
      camera.updateMatrixWorld();
      scene.updateMatrixWorld(true);
    },
  });
  const camera = new THREE.OrthographicCamera(-8, 8, 6, -6, 0.05, 1000);
  camera.position.copy(previous.position);
  camera.quaternion.copy(previous.quaternion);
  camera.updateMatrixWorld();
  gizmo.camera = camera;
  const point = direction.clone().applyQuaternion(gizmo.quaternion);
  assert.ok(
    gizmo.handleClick({
      clientX: 64 + point.x * 32,
      clientY: 64 - point.y * 32,
    }),
  );
  gizmo.update(1);
  assert.ok(
    camera.position.clone().normalize().distanceTo(direction) < 1e-6,
    "Signed endpoints must pick the correct view before the first render after a projection switch",
  );
  gizmo.dispose();
}

const labels = [],
  host = {
    clientWidth: 800,
    clientHeight: 600,
    append(node) {
      labels.push(node);
    },
  };
const scene = new THREE.Scene(),
  guides = createSceneAxes(scene, host, colors);
assert.equal(labels.length, 6);
const luminance = (color) =>
  0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
const canvasLuminance = luminance(new THREE.Color("#aab8c3"));
for (const label of labels) {
  const ink = luminance(new THREE.Color(label.style.color));
  assert.ok(
    (canvasLuminance + 0.05) / (ink + 0.05) >= 4.5,
    "Small axis labels need readable ink on the canvas",
  );
}
const lines = scene.children[0].children;
assert.equal(lines.length, 3);
guides.setFloor(-0.5);
lines.forEach((line, axis) => {
  const positions = line.geometry.getAttribute("position");
  assert.equal(line.material.color.getHexString(), colors[axis].slice(1));
  assert.equal(positions.getComponent(0, axis), -50);
  assert.equal(positions.getComponent(1, axis), 50);
  if (axis !== 1) assert.ok(Math.abs(positions.getY(0) + 0.497) < 1e-6);
});
function checkLabels(camera) {
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  guides.update(camera, new THREE.Vector3());
  const visible = labels.filter((label) => !label.hidden);
  assert.ok(visible.length >= 3);
  for (const label of visible) {
    const x = parseFloat(label.style.left),
      y = parseFloat(label.style.top);
    assert.ok(x >= 18 && x <= 782 && y >= 12 && y <= 588);
  }
}
const perspective = new THREE.PerspectiveCamera(42, 4 / 3, 0.05, 1000);
perspective.position.set(9, 8, 12);
checkLabels(perspective);
const top = new THREE.OrthographicCamera(-8, 8, 6, -6, 0.05, 1000);
top.position.set(0, 10, 0);
top.up.set(0, 0, -1);
checkLabels(top);
const visible = labels.filter((label) => !label.hidden);
for (let i = 0; i < visible.length; i++)
  for (let j = i + 1; j < visible.length; j++) {
    const a = visible[i].style,
      b = visible[j].style;
    assert.ok(
      Math.abs(parseFloat(a.left) - parseFloat(b.left)) >= 34 ||
        Math.abs(parseFloat(a.top) - parseFloat(b.top)) >= 24,
      "Signed labels must not overlap in cardinal views",
    );
  }
guides.dispose();
assert.equal(scene.children.length, 0);
console.log(
  "Orientation checks passed: six signed gizmo endpoints, disposal, colored scene axes, projection/clipping and cardinal-label separation.",
);
