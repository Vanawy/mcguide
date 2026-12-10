import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import ts from "typescript";
import * as THREE from "three";
import { insideSlices } from "../src/spatial.ts";

// Exercise the real scene/update path with minimal model-loader fixtures and the
// supported missing-asset fallback. Actual head/item pixels are checked in Chromium.
const exports = {};
vm.runInNewContext(
  ts.transpileModule(
    await readFile(new URL("../src/marker-scene.ts", import.meta.url), "utf8"),
    {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
      },
    },
  ).outputText,
  {
    exports,
    require(name) {
      if (name === "three") return THREE;
      if (name === "./spatial") return { insideSlices };
      if (name === "./mob-models")
        return { mobReferences: async () => [{ model: {} }] };
      if (name === "block-model-renderer")
        return {
          parseItemDefinition: async () => [{ model: {} }],
          resolveModelData: async () => ({ textures: {} }),
          loadModel: async () =>
            new THREE.Group().add(
              new THREE.Mesh(
                new THREE.BoxGeometry(1, 1, 1),
                new THREE.ShaderMaterial({
                  uniforms: {
                    light0: { value: new THREE.Vector3(0, 0, 1) },
                    light1: { value: new THREE.Vector3(0, 1, 0) },
                    shadeOverride: { value: new THREE.Vector3(1, 0, 0) },
                  },
                }),
              ),
            ),
        };
      throw new Error(`Unexpected dependency ${name}`);
    },
    document: {
      createElement(tag) {
        assert.equal(tag, "canvas");
        return {
          getContext: () => ({
            measureText: (text) => ({ width: text.length * 12 }),
            fillRect() {},
            fillText() {},
          }),
        };
      },
    },
  },
);
const colors = {
  added: "#286140",
  removed: "#b42332",
  ink: "#202a31",
  surface: "#ffffff",
  warning: "#80500e",
  warningSurface: "#fff8e6",
};
const anchors = [
  { kind: "mob", id: "minecraft:zombie", pos: [0, 0, 0] },
  { kind: "item", id: "minecraft:water_bucket", pos: [0, 0, 0] },
  { kind: "mob", id: "minecraft:cow", pos: [2, 0, 0] },
];
const snapshot = {
  marker_anchors: anchors,
  markers: anchors.slice(0, 2).map((a) => ({ ...a, quantity: 2 })),
  markers_added: [{ ...anchors[0], quantity: 1 }],
  markers_removed: anchors
    .filter((a) => a.kind === "mob")
    .map((a) => ({ ...a, quantity: 1 })),
};
for (const assets of [null, {}])
  for (const camera of [
    new THREE.PerspectiveCamera(45, 1, 0.01, 100),
    new THREE.OrthographicCamera(-3, 3, 3, -3, 0.01, 100),
  ]) {
    const handle = await exports.createMarkerScene(
      assets,
      snapshot,
      [null, null, null],
      true,
      colors,
      () => false,
    );
    const parent = new THREE.Group();
    parent.rotation.set(0.1, -0.4, 0.2);
    parent.add(handle.group);
    const meshes = [];
    handle.group.traverse((object) => {
      if (object instanceof THREE.Mesh) meshes.push(object);
    });
    const positions = handle.group.children
      .filter((o) => !(o instanceof THREE.Sprite))
      .map((o) => o.position.toArray());
    const lights = new Set();
    for (const mesh of meshes)
      for (const material of [].concat(mesh.material))
        if (material instanceof THREE.ShaderMaterial)
          for (const uniform of Object.values(material.uniforms))
            lights.add(uniform.value);
    let baseline;
    let lightBaseline;
    for (const direction of [
      [0, 1, 4],
      [4, 1, 0],
      [0, 1, -4],
      [0.01, 4, 0.01],
    ]) {
      camera.position.set(...direction);
      camera.lookAt(0, 0.78, 0);
      camera.updateMatrixWorld(true);
      handle.update(camera, 500);
      parent.updateMatrixWorld(true);
      const viewRotation = camera
        .getWorldQuaternion(new THREE.Quaternion())
        .invert();
      const relative = meshes.map((mesh) =>
        viewRotation
          .clone()
          .multiply(mesh.getWorldQuaternion(new THREE.Quaternion())),
      );
      const relativeLights = [...lights].map((light) =>
        light.clone().applyQuaternion(viewRotation),
      );
      if (!lightBaseline) lightBaseline = relativeLights;
      else
        relativeLights.forEach((light, i) =>
          assert.ok(
            light.distanceTo(lightBaseline[i]) < 1e-6,
            "Marker lighting must stay fixed relative to the camera",
          ),
        );
      if (!baseline) baseline = relative;
      else
        relative.forEach((rotation, i) =>
          assert.ok(
            rotation.angleTo(baseline[i]) < 1e-6,
            "Live markers and removal/addition outlines must keep their orientation relative to the camera",
          ),
        );
      assert.deepEqual(
        handle.group.children
          .filter((o) => !(o instanceof THREE.Sprite))
          .map((o) => o.position.toArray()),
        positions,
        "Orbiting must not move authored marker slots",
      );
    }
    handle.dispose();
  }
console.log(
  "Marker facing checks passed: perspective/orthographic orbit, parent transforms, co-located slots, live markers and diff ghosts.",
);
