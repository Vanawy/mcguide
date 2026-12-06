import * as THREE from "three";
import { ViewHelper } from "three/addons/helpers/ViewHelper.js";

export type AxisColors = readonly [string, string, string];
// Three r187 exposes camera rebinding; the installed r183 typings omit it.
type CameraBoundViewHelper = ViewHelper & { camera: THREE.Camera };
const axisNames = ["X", "Y", "Z"] as const;
const gridHalfSize = 50;

/** Clip in homogeneous coordinates before dividing by w. Projecting an axis
 * behind a perspective camera first would put its label on the wrong side. */
function visibleSegment(start: THREE.Vector4, end: THREE.Vector4) {
  let from = 0,
    through = 1;
  for (const axis of ["x", "y", "z"] as const) {
    for (const sign of [-1, 1]) {
      const a = start.w + sign * start[axis],
        b = end.w + sign * end[axis];
      if (a < 0 && b < 0) return null;
      if (a < 0) from = Math.max(from, a / (a - b));
      if (b < 0) through = Math.min(through, a / (a - b));
    }
  }
  if (from >= through) return null;
  return [start.clone().lerp(end, from), start.clone().lerp(end, through)].map(
    (point) => point.multiplyScalar(1 / point.w),
  );
}

function endpointTexture(label: string, color: string, negative: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const context = canvas.getContext("2d")!;
  context.beginPath();
  context.arc(64, 64, 44, 0, Math.PI * 2);
  context.fillStyle = negative ? "#ffffff" : color;
  context.fill();
  context.strokeStyle = color;
  context.lineWidth = 6;
  context.stroke();
  context.fillStyle = negative ? color : "#ffffff";
  context.font = "600 44px system-ui, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(label, 64, 66);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** ViewHelper only labels positive endpoints through its public label API.
 * Decorate its existing Sprite children so all six signs retain native picking
 * and camera animation. The adapter is tied to the pinned Three.js version. */
export function createSignedViewHelper(
  camera: THREE.Camera,
  canvas: HTMLCanvasElement,
  colors: AxisColors,
) {
  const helper = new ViewHelper(camera, canvas) as CameraBoundViewHelper;
  const materials = new Set<THREE.SpriteMaterial>();
  const textures = new Set<THREE.Texture>();
  for (const child of helper.children) {
    if (child instanceof THREE.Sprite) {
      const position = child.position.toArray();
      const axis = position.findIndex((value) => Math.abs(value) > 0.5);
      if (axis < 0) continue;
      const negative = position[axis] < 0;
      materials.add(child.material);
      if (child.material.map) textures.add(child.material.map);
      child.material = new THREE.SpriteMaterial({
        map: endpointTexture(
          `${negative ? "−" : "+"}${axisNames[axis]}`,
          colors[axis],
          negative,
        ),
        toneMapped: false,
      });
    } else if (
      child instanceof THREE.Mesh &&
      child.material instanceof THREE.MeshBasicMaterial
    ) {
      const direction = new THREE.Vector3(1, 0, 0).applyQuaternion(
        child.quaternion,
      );
      const axis = direction
        .toArray()
        .map(Math.abs)
        .indexOf(Math.max(...direction.toArray().map(Math.abs)));
      child.material.color.set(colors[axis]);
    }
  }
  // Negative endpoints originally share a material/texture; dispose each once.
  textures.forEach((texture) => texture.dispose());
  materials.forEach((material) => material.dispose());
  return helper;
}

/** Scene-only guides: never part of build bounds, snapshots, or thumbnails. */
export function createSceneAxes(
  scene: THREE.Scene,
  host: HTMLElement,
  colors: AxisColors,
) {
  const group = new THREE.Group();
  scene.add(group);
  const lines = axisNames.map((_, axis) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(new Float32Array(6), 3),
    );
    const line = new THREE.Line(
      geometry,
      new THREE.LineBasicMaterial({ color: colors[axis], depthWrite: false }),
    );
    line.renderOrder = 1;
    group.add(line);
    return line;
  });
  const labels = axisNames.flatMap((name, axis) =>
    [-1, 1].map((sign) => {
      const element = document.createElement("span");
      element.className = "scene-axis-label";
      element.textContent = `${sign < 0 ? "−" : "+"}${name}`;
      // Same axis hue, with darker ink for small text on the slate canvas.
      element.style.color = new THREE.Color(colors[axis])
        .multiplyScalar(0.5)
        .getStyle();
      element.setAttribute("aria-hidden", "true");
      host.append(element);
      return { element, axis, sign };
    }),
  );
  let floor = -0.51;
  function setFloor(value: number) {
    floor = value + 0.003;
    lines.forEach((line, axis) => {
      const start = new THREE.Vector3(),
        end = new THREE.Vector3();
      start.setComponent(axis, -gridHalfSize);
      end.setComponent(axis, gridHalfSize);
      if (axis !== 1) start.y = end.y = floor;
      const positions = line.geometry.getAttribute("position");
      positions.setXYZ(0, start.x, start.y, start.z);
      positions.setXYZ(1, end.x, end.y, end.z);
      positions.needsUpdate = true;
      line.geometry.computeBoundingSphere();
    });
  }
  setFloor(-0.51);
  return {
    setFloor,
    update(camera: THREE.PerspectiveCamera | THREE.OrthographicCamera) {
      const width = host.clientWidth,
        height = host.clientHeight;
      const projection = new THREE.Matrix4().multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      );
      const projected = labels
        .flatMap((label) => {
          label.element.hidden = true;
          const start = new THREE.Vector4(
            0,
            label.axis === 1 ? 0 : floor,
            0,
            1,
          );
          const end = start
            .clone()
            .setComponent(label.axis, label.sign * gridHalfSize);
          const segment = visibleSegment(
            start.applyMatrix4(projection),
            end.applyMatrix4(projection),
          );
          if (!segment) return [];
          const [near, far] = segment;
          const dx = ((far.x - near.x) * width) / 2,
            dy = (-(far.y - near.y) * height) / 2;
          const length = Math.hypot(dx, dy);
          if (length < 64) return [];
          // Inset from the visible end of each signed axis, like grid labels.
          // A slight perpendicular offset keeps the text off its center line.
          const inset = Math.min(32, length / 3);
          return {
            ...label,
            depth: far.z,
            x:
              ((far.x + 1) * width) / 2 -
              (dx / length) * inset +
              (dy / length) * 9,
            y:
              ((1 - far.y) * height) / 2 -
              (dy / length) * inset -
              (dx / length) * 9,
          };
        })
        .sort((a, b) => a.depth - b.depth);
      const visible: { x: number; y: number }[] = [];
      for (const label of projected) {
        // Hide off-screen and overlapping labels, preferring the nearer sign in
        // cardinal views where opposite endpoints project onto the same spot.
        const clipped =
          label.x < 18 ||
          label.x > width - 18 ||
          label.y < 12 ||
          label.y > height - 12;
        const overlaps = visible.some(
          (other) =>
            Math.abs(other.x - label.x) < 34 &&
            Math.abs(other.y - label.y) < 24,
        );
        label.element.hidden = clipped || overlaps;
        if (label.element.hidden) continue;
        label.element.style.left = `${label.x}px`;
        label.element.style.top = `${label.y}px`;
        visible.push(label);
      }
    },
    dispose() {
      lines.forEach((line) => {
        line.geometry.dispose();
        line.material.dispose();
      });
      group.removeFromParent();
      labels.forEach((label) => label.element.remove());
    },
  };
}
