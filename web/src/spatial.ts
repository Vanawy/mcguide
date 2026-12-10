import * as THREE from "three";
import type { PlacedBlock, Position, SliceRanges } from "./types";

export type RegionTarget = { min: Position; max: Position };
export const cellBounds = (target: RegionTarget) =>
  new THREE.Box3(
    new THREE.Vector3(...target.min).addScalar(-0.5),
    new THREE.Vector3(...target.max).addScalar(0.5),
  );
export const insideSlices = (pos: Position, ranges: SliceRanges) =>
  pos.every((p, a) => !ranges[a] || (p >= ranges[a]![0] && p <= ranges[a]![1]));

function dispose(group: THREE.Group) {
  group.traverse((object) => {
    if (object instanceof THREE.LineSegments || object instanceof THREE.Mesh) {
      object.geometry.dispose();
      for (const material of Array.isArray(object.material)
        ? object.material
        : [object.material])
        material.dispose();
    }
  });
  group.clear();
}
function outline(box: THREE.Box3, color: number, opacity: number) {
  const size = box.getSize(new THREE.Vector3());
  const cube = new THREE.BoxGeometry(size.x, size.y, size.z);
  const geometry = new THREE.EdgesGeometry(cube);
  cube.dispose();
  const lines = new THREE.LineSegments(
    geometry,
    new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthTest: false,
      depthWrite: false,
    }),
  );
  lines.position.copy(box.getCenter(new THREE.Vector3()));
  lines.renderOrder = 35;
  return lines;
}

export function spatialHelpers(scene: THREE.Scene, host: HTMLElement) {
  const origin = new THREE.Group(),
    reference = new THREE.Group();
  scene.add(origin, reference);
  const originLabel = document.createElement("span");
  originLabel.className = "origin-label";
  originLabel.textContent = "0,0,0";
  originLabel.hidden = true;
  host.append(originLabel);
  let originOn = false;
  return {
    origin(enabled: boolean, ranges: SliceRanges) {
      originOn = enabled;
      dispose(origin);
      originLabel.hidden = !enabled;
      originLabel.style.opacity = insideSlices([0, 0, 0], ranges) ? "1" : "0.3";
      if (enabled)
        origin.add(
          outline(
            cellBounds({ min: [0, 0, 0], max: [0, 0, 0] }),
            0x287bd1,
            insideSlices([0, 0, 0], ranges) ? 1 : 0.3,
          ),
        );
    },
    reference(
      target: RegionTarget | null,
      blocks: { pos: Position }[],
      ranges: SliceRanges,
    ) {
      dispose(reference);
      if (!target) return false;
      const clipped: RegionTarget = {
        min: target.min.map((p, a) =>
          Math.max(p, ranges[a]?.[0] ?? p),
        ) as Position,
        max: target.max.map((p, a) =>
          Math.min(p, ranges[a]?.[1] ?? p),
        ) as Position,
      };
      const outside = clipped.min.some((p, a) => p > clipped.max[a]);
      const cut =
        outside ||
        clipped.min.some((p, a) => p !== target.min[a]) ||
        clipped.max.some((p, a) => p !== target.max[a]);
      reference.add(outline(cellBounds(target), 0xb47910, cut ? 0.25 : 0.95));
      if (cut && !outside)
        reference.add(outline(cellBounds(clipped), 0xb47910, 0.9));
      const matches = [
        ...new Map(
          blocks.map((block) => [block.pos.join(","), block]),
        ).values(),
      ].filter(
        (b) =>
          insideSlices(b.pos, ranges) &&
          b.pos.every((p, a) => p >= target.min[a] && p <= target.max[a]),
      );
      const unit = new THREE.BoxGeometry(1.015, 1.015, 1.015),
        edge = new THREE.EdgesGeometry(unit);
      unit.dispose();
      const vertices = edge.attributes.position.array;
      const buffer = new Float32Array(matches.length * vertices.length);
      for (let n = 0; n < matches.length; n++)
        for (let i = 0; i < vertices.length; i++)
          buffer[n * vertices.length + i] = vertices[i] + matches[n].pos[i % 3];
      edge.dispose();
      if (buffer.length) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(buffer, 3));
        const lines = new THREE.LineSegments(
          geometry,
          new THREE.LineBasicMaterial({
            color: 0xb47910,
            depthTest: false,
            depthWrite: false,
          }),
        );
        lines.renderOrder = 36;
        reference.add(lines);
      }
      return outside;
    },
    update(camera: THREE.Camera) {
      if (!originOn) return;
      const point = new THREE.Vector3(0, 0.65, 0).project(camera);
      originLabel.hidden = point.z < -1 || point.z > 1;
      originLabel.style.left = `${((point.x + 1) * host.clientWidth) / 2}px`;
      originLabel.style.top = `${((1 - point.y) * host.clientHeight) / 2}px`;
    },
    dispose() {
      dispose(origin);
      dispose(reference);
      origin.removeFromParent();
      reference.removeFromParent();
      originLabel.remove();
    },
  };
}

/** Synthetic geometry belongs to the view, never to the block registry. */
export function placeholderScene(blocks: PlacedBlock[], color?: string) {
  const group = new THREE.Group();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 8;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#e4ebf0";
  context.fillRect(0, 0, 8, 8);
  context.fillStyle = "#8da1b3";
  context.fillRect(0, 0, 4, 4);
  context.fillRect(4, 4, 4, 4);
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  const geometry = new THREE.BoxGeometry(1, 1, 1),
    material = new THREE.MeshBasicMaterial(
      color
        ? { color, wireframe: true, depthTest: false, depthWrite: false }
        : { map: texture },
    );
  const mesh = new THREE.InstancedMesh(geometry, material, blocks.length);
  blocks.forEach((b, i) =>
    mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(...b.pos)),
  );
  group.add(mesh);
  return {
    group,
    dispose() {
      group.removeFromParent();
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
