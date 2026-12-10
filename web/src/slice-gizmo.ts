import * as THREE from "three";
import type { Axis, Endpoint } from "./slice-state";

/** Geometry only. DOM hit areas, keyboard interaction, and slice state belong
 * to slice-handles; this adapter draws the box and its six world-space grips. */
export function createSliceGizmo(
  scene: THREE.Scene,
  colors: readonly [string, string, string],
) {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  const positions = new Float32Array(72),
    edgeColors = new Float32Array(72);
  const frameGeometry = new THREE.BufferGeometry();
  frameGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(positions, 3),
  );
  frameGeometry.setAttribute("color", new THREE.BufferAttribute(edgeColors, 3));
  const frameMaterial = new THREE.LineDashedMaterial({
    vertexColors: true,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    opacity: 0.8,
    dashSize: 0.2,
    gapSize: 0.12,
  });
  const frame = new THREE.LineSegments(frameGeometry, frameMaterial);
  frame.renderOrder = 40;
  frame.frustumCulled = false;
  group.add(frame);
  const faceGeometry = new THREE.BufferGeometry();
  faceGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array(12), 3),
  );
  const faceMaterial = new THREE.LineBasicMaterial({
    depthTest: false,
    depthWrite: false,
  });
  const face = new THREE.LineLoop(faceGeometry, faceMaterial);
  face.renderOrder = 46;
  face.visible = false;
  face.frustumCulled = false;
  group.add(face);
  const cubeGeometry = new THREE.BoxGeometry(1, 1, 1);
  const cubeEdges = new THREE.EdgesGeometry(cubeGeometry);
  const grips = ([0, 1, 2] as const).flatMap((axis) =>
    ([0, 1] as const).map((side) => {
      const color = new THREE.Color(colors[axis]);
      const materials = [0.85, 0.62, 1.15, 0.55, 1, 0.72].map(
        (shade) =>
          new THREE.MeshBasicMaterial({
            color: side
              ? color.clone().multiplyScalar(shade)
              : color
                  .clone()
                  .lerp(new THREE.Color("white"), 0.8)
                  .multiplyScalar(shade),
            depthTest: false,
            depthWrite: false,
          }),
      );
      const cube = new THREE.Mesh(cubeGeometry, materials);
      cube.renderOrder = 50;
      cube.frustumCulled = false;
      const edgeMaterial = new THREE.LineBasicMaterial({
        color: side
          ? color.clone().lerp(new THREE.Color("white"), 0.8)
          : color.clone().multiplyScalar(0.65),
        depthTest: false,
        depthWrite: false,
      });
      const edges = new THREE.LineSegments(cubeEdges, edgeMaterial);
      edges.renderOrder = 51;
      cube.add(edges);
      group.add(cube);
      const stemGeometry = new THREE.BufferGeometry();
      stemGeometry.setAttribute(
        "position",
        new THREE.BufferAttribute(new Float32Array(6), 3),
      );
      const stemMaterial = new THREE.LineBasicMaterial({
        color,
        depthTest: false,
        depthWrite: false,
      });
      const stem = new THREE.LineSegments(stemGeometry, stemMaterial);
      stem.renderOrder = 45;
      stem.frustumCulled = false;
      group.add(stem);
      return {
        cube,
        materials,
        edgeMaterial,
        stem,
        stemGeometry,
        stemMaterial,
      };
    }),
  );
  let lastBounds = "";

  function worldPerPixel(
    point: THREE.Vector3,
    camera: THREE.Camera,
    height: number,
  ) {
    if (camera instanceof THREE.OrthographicCamera)
      return (camera.top - camera.bottom) / camera.zoom / Math.max(1, height);
    if (camera instanceof THREE.PerspectiveCamera) {
      const depth = point
        .clone()
        .sub(camera.position)
        .dot(camera.getWorldDirection(new THREE.Vector3()));
      return (
        (2 *
          Math.max(camera.near, depth) *
          Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) /
        camera.zoom /
        Math.max(1, height)
      );
    }
    return 0.02;
  }
  return {
    visible(visible: boolean) {
      group.visible = visible;
    },
    frame(
      box: THREE.Box3,
      camera: THREE.Camera,
      height: number,
      emphasis?: { axis: Axis; side: Endpoint },
    ) {
      const signature = [...box.min.toArray(), ...box.max.toArray()].join();
      if (signature !== lastBounds) {
        lastBounds = signature;
        let offset = 0;
        for (const axis of [0, 1, 2] as const) {
          const other = [0, 1, 2].filter((a) => a !== axis);
          const color = new THREE.Color(colors[axis]);
          for (const first of [box.min, box.max])
            for (const second of [box.min, box.max]) {
              for (const end of [box.min, box.max]) {
                const point = new THREE.Vector3().setComponent(
                  axis,
                  end.getComponent(axis),
                );
                point.setComponent(other[0], first.getComponent(other[0]));
                point.setComponent(other[1], second.getComponent(other[1]));
                point.toArray(positions, offset);
                color.toArray(edgeColors, offset);
                offset += 3;
              }
            }
        }
        frameGeometry.attributes.position.needsUpdate = true;
        frameGeometry.attributes.color.needsUpdate = true;
        frame.computeLineDistances();
      }
      const scale = worldPerPixel(
        box.getCenter(new THREE.Vector3()),
        camera,
        height,
      );
      frameMaterial.dashSize = scale * 6;
      frameMaterial.gapSize = scale * 3;
      face.visible = !!emphasis;
      if (emphasis) {
        const other = [0, 1, 2].filter((axis) => axis !== emphasis.axis);
        const array = faceGeometry.attributes.position.array;
        for (const [i, pair] of [
          [0, [0, 0]],
          [1, [1, 0]],
          [2, [1, 1]],
          [3, [0, 1]],
        ] as const) {
          const point = new THREE.Vector3().setComponent(
            emphasis.axis,
            (emphasis.side ? box.max : box.min).getComponent(emphasis.axis),
          );
          point.setComponent(
            other[0],
            (pair[0] ? box.max : box.min).getComponent(other[0]),
          );
          point.setComponent(
            other[1],
            (pair[1] ? box.max : box.min).getComponent(other[1]),
          );
          point.toArray(array, i * 3);
        }
        faceGeometry.attributes.position.needsUpdate = true;
        faceMaterial.color.set(colors[emphasis.axis]);
      }
    },
    grip(
      axis: Axis,
      side: Endpoint,
      anchor: THREE.Vector3,
      screen: THREE.Vector2,
      width: number,
      height: number,
      camera: THREE.Camera,
      active: boolean,
    ) {
      const grip = grips[axis * 2 + side];
      const projected = anchor.clone().project(camera);
      const depth =
        Number.isFinite(projected.z) && projected.z >= -1 && projected.z <= 1
          ? projected.z
          : 0.95;
      const position = new THREE.Vector3(
        (screen.x / width) * 2 - 1,
        1 - (screen.y / height) * 2,
        depth,
      ).unproject(camera);
      grip.cube.position.copy(position);
      grip.cube.scale.setScalar(
        worldPerPixel(position, camera, height) * (active ? 17 : 14),
      );
      const array = grip.stemGeometry.attributes.position.array;
      anchor.toArray(array, 0);
      position.toArray(array, 3);
      grip.stemGeometry.attributes.position.needsUpdate = true;
    },
    dispose() {
      group.removeFromParent();
      frameGeometry.dispose();
      frameMaterial.dispose();
      faceGeometry.dispose();
      faceMaterial.dispose();
      cubeGeometry.dispose();
      cubeEdges.dispose();
      for (const grip of grips) {
        grip.materials.forEach((material) => material.dispose());
        grip.edgeMaterial.dispose();
        grip.stemGeometry.dispose();
        grip.stemMaterial.dispose();
      }
    },
  };
}
