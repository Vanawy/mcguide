import * as THREE from "three";
import {
  sliceView,
  type Inspection,
  type Axis,
  type Endpoint,
  type SliceLimits,
} from "./slice-state";
import type { SliceRanges } from "./types";
import { createSliceGizmo } from "./slice-gizmo";

type Boundary = {
  axis: Axis;
  side: Endpoint;
  button: HTMLButtonElement;
};
type Drag = {
  boundary: Boundary;
  pointer: number;
  x: number;
  y: number;
  value: number;
  direction: THREE.Vector2;
  before: SliceRanges;
  fallback: boolean;
};

/** Screen-sized, keyboard-accessible handles anchored to the six world-space
 * cell boundaries. Camera-facing axes use a vertical drag rather than becoming
 * inaccessible in orthographic views. No block editing occurs here. */
export function createSliceHandles(
  host: HTMLElement,
  scene: THREE.Scene,
  colors: readonly [string, string, string],
  camera: () => THREE.Camera,
  edit: (axis: Axis, side: Endpoint, value: number) => void,
  restore: (ranges: SliceRanges) => void,
  gesture: (active: boolean) => void,
) {
  let state: Inspection;
  let limits: SliceLimits = [
    [0, 0],
    [0, 0],
    [0, 0],
  ];
  let available = false;
  let stepLimits = limits;
  let displayed = { ranges: limits, limits };
  let drag: Drag | null = null;
  let hovered: Boundary | null = null;
  let lastLayout = "";
  const layer = document.createElement("div");
  layer.className = "slice-handles";
  layer.hidden = true;
  const hint = document.createElement("span");
  hint.className = "slice-drag-hint";
  hint.hidden = true;
  layer.append(hint);
  host.append(layer);
  const gizmo = createSliceGizmo(scene, colors);
  const boundaries: Boundary[] = [];

  const interval = (axis: Axis) => displayed.ranges[axis];
  function box() {
    return new THREE.Box3(
      new THREE.Vector3(
        ...([0, 1, 2] as const).map((a) => interval(a)[0] - 0.5),
      ),
      new THREE.Vector3(
        ...([0, 1, 2] as const).map((a) => interval(a)[1] + 0.5),
      ),
    );
  }
  function anchor(boundary: Boundary) {
    const region = box(),
      point = region.getCenter(new THREE.Vector3());
    point.setComponent(
      boundary.axis,
      (boundary.side === 0 ? region.min : region.max).getComponent(
        boundary.axis,
      ),
    );
    return point;
  }
  function project(point: THREE.Vector3) {
    const projected = point.clone().project(camera());
    return new THREE.Vector2(
      ((projected.x + 1) * host.clientWidth) / 2,
      ((1 - projected.y) * host.clientHeight) / 2,
    );
  }
  function finish(cancel: boolean) {
    if (!drag) return;
    const current = drag;
    drag = null;
    current.boundary.button.classList.remove("dragging");
    if (current.boundary.button.hasPointerCapture(current.pointer))
      current.boundary.button.releasePointerCapture(current.pointer);
    gesture(false);
    if (cancel) restore(current.before);
    update();
  }
  for (const axis of [0, 1, 2] as const)
    for (const side of [0, 1] as const) {
      const button = document.createElement("button");
      button.className = "slice-handle";
      button.dataset.axis = String(axis);
      button.dataset.side = String(side);
      button.setAttribute("role", "slider");
      button.innerHTML =
        '<span class="slice-handle-label" aria-hidden="true"><span class="slice-handle-name"></span><span class="slice-handle-value"></span></span>';
      layer.append(button);
      const boundary = { axis, side, button };
      boundaries.push(boundary);
      const label = `${"XYZ"[axis]} ${side === 0 ? "Min" : "Max"}`;
      button.querySelector(".slice-handle-name")!.textContent = label;
      button.setAttribute("aria-label", label);
      button.onpointerenter = () => {
        hovered = boundary;
      };
      button.onpointerleave = () => {
        if (hovered === boundary) hovered = null;
      };
      button.onpointerdown = (event) => {
        if (
          event.button !== 0 ||
          drag ||
          document.querySelector("dialog:modal")
        )
          return;
        event.preventDefault();
        event.stopPropagation();
        button.focus({ preventScroll: true });
        gesture(true);
        const point = anchor(boundary),
          screen = project(point);
        const unit = new THREE.Vector3().setComponent(axis, 1);
        let direction = project(point.clone().add(unit)).sub(screen);
        const cameraUp = new THREE.Vector3(0, 1, 0).applyQuaternion(
          camera().quaternion,
        );
        const verticalScale = Math.max(
          4,
          project(point.clone().add(cameraUp)).distanceTo(screen),
        );
        const fallback = direction.length() < verticalScale * 0.15;
        if (fallback) direction = new THREE.Vector2(0, -verticalScale);
        drag = {
          boundary,
          pointer: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          value: interval(axis)[side],
          direction,
          before: structuredClone(state.ranges),
          fallback,
        };
        button.classList.add("dragging");
        button.setPointerCapture(event.pointerId);
      };
      button.onpointermove = (event) => {
        if (
          !drag ||
          drag.boundary !== boundary ||
          drag.pointer !== event.pointerId
        )
          return;
        const movement = new THREE.Vector2(
          event.clientX - drag.x,
          event.clientY - drag.y,
        );
        const delta = movement.dot(drag.direction) / drag.direction.lengthSq();
        edit(axis, side, Math.round(drag.value + delta));
      };
      button.onpointerup = (event) => {
        if (drag?.pointer === event.pointerId) finish(false);
      };
      button.onpointercancel = () => finish(true);
      button.onlostpointercapture = () => finish(true);
      button.onkeydown = (event) => {
        if (document.querySelector("dialog:modal")) return;
        if (event.key === "Escape" && drag) {
          event.preventDefault();
          event.stopPropagation();
          finish(true);
          return;
        }
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const sign = {
          ArrowLeft: -1,
          ArrowDown: -1,
          ArrowRight: 1,
          ArrowUp: 1,
        }[event.key];
        if (!sign) return;
        event.preventDefault();
        event.stopPropagation();
        edit(
          axis,
          side,
          interval(axis)[side] + sign * (event.shiftKey ? 10 : 1),
        );
      };
    }

  function update() {
    if (layer.hidden || !state) {
      gizmo.visible(false);
      return;
    }
    const emphasis =
      drag?.boundary ??
      hovered ??
      boundaries.find((b) => document.activeElement === b.button);
    gizmo.visible(true);
    const hostRect = host.getBoundingClientRect();
    const occupied: { x: number; y: number; w: number; h: number }[] = [];
    for (const obstacle of [
      host.querySelector(".orientation-gizmo"),
      document.getElementById("slice-panel"),
      document.getElementById("view-status"),
    ]) {
      if (!(obstacle instanceof HTMLElement) || obstacle.hidden) continue;
      const rect = obstacle.getBoundingClientRect();
      occupied.push({
        x: rect.left - hostRect.left,
        y: rect.top - hostRect.top,
        w: rect.width,
        h: rect.height,
      });
    }
    const widths = boundaries.map((b) => b.button.offsetWidth || 90);
    const layout = JSON.stringify([
      host.clientWidth,
      host.clientHeight,
      camera().matrixWorld.elements,
      camera().projectionMatrix.elements,
      state.ranges,
      limits,
      stepLimits,
      occupied,
      widths,
      drag?.fallback ?? false,
      emphasis?.axis,
      emphasis?.side,
    ]);
    if (layout === lastLayout) return;
    lastLayout = layout;
    gizmo.frame(box(), camera(), host.clientHeight, emphasis);
    const cellWidth = Math.max(...widths) + 8;
    const grid: { x: number; y: number }[] = [];
    for (let y = 6; y <= host.clientHeight - 34; y += 34)
      for (let x = 6; x <= host.clientWidth - cellWidth; x += cellWidth)
        grid.push({ x, y });
    const compact = host.clientWidth < 520;
    hint.hidden = !drag?.fallback;
    for (const boundary of boundaries) {
      const { axis, side, button } = boundary;
      const value = interval(axis)[side];
      const valueLabel = String(value);
      const span = button.querySelector<HTMLElement>(".slice-handle-value")!;
      if (span.textContent !== valueLabel) span.textContent = valueLabel;
      button.setAttribute(
        "aria-description",
        "Drag or use arrows. Shift moves ten blocks. Escape cancels a drag.",
      );
      button.setAttribute(
        "aria-valuemin",
        String(side ? interval(axis)[0] : displayed.limits[axis][0]),
      );
      button.setAttribute(
        "aria-valuemax",
        String(side ? displayed.limits[axis][1] : interval(axis)[1]),
      );
      button.setAttribute("aria-valuenow", String(value));
      const worldAnchor = anchor(boundary);
      const actual = project(worldAnchor);
      const outward = project(
        worldAnchor
          .clone()
          .add(new THREE.Vector3().setComponent(axis, side ? 1 : -1)),
      ).sub(actual);
      if (outward.lengthSq() > 0.01) outward.normalize().multiplyScalar(22);
      const desired = actual.clone().add(outward);
      const w = button.offsetWidth || 28,
        h = 28;
      const clamp = (x: number, max: number) =>
        Math.max(6, Math.min(Math.max(6, max), x));
      const target = {
        x: clamp(desired.x - w / 2, host.clientWidth - w - 6),
        y: clamp(desired.y - h / 2, host.clientHeight - h - 6),
        w,
        h,
      };
      let candidate = target;
      // Deterministic nearest free screen position, including the Properties
      // window and orientation gizmo. Leader lines preserve the world anchor.
      const candidates = [];
      for (let ring = 0; ring < (compact ? 0 : 18); ring++) {
        const offsets = ring
          ? [
              [0, ring * 34],
              [0, -ring * 34],
              [ring * (w + 8), 0],
              [-ring * (w + 8), 0],
              [w + 8, ring * 34],
              [w + 8, -ring * 34],
            ]
          : [[0, 0]];
        for (const [dx, dy] of offsets) {
          candidates.push({
            ...target,
            x: clamp(target.x + dx, host.clientWidth - w - 6),
            y: clamp(target.y + dy, host.clientHeight - h - 6),
          });
        }
      }
      // On narrow canvases a common grid avoids fragmenting the only free
      // space into gaps too small for the remaining handles.
      candidates.push(
        ...grid
          .map((point) => ({ ...point, w, h }))
          .sort(
            (a, b) =>
              Math.hypot(a.x - target.x, a.y - target.y) -
              Math.hypot(b.x - target.x, b.y - target.y),
          ),
      );
      candidate =
        candidates.find(
          (candidate) =>
            !occupied.some(
              (r) =>
                candidate.x < r.x + r.w + 4 &&
                candidate.x + w + 4 > r.x &&
                candidate.y < r.y + r.h + 4 &&
                candidate.y + h + 4 > r.y,
            ),
        ) ?? target;
      occupied.push(candidate);
      button.style.left = `${candidate.x}px`;
      button.style.top = `${candidate.y}px`;
      if (drag?.boundary === boundary && drag.fallback) {
        hint.textContent = `Up increases · Down decreases · ${value}`;
        hint.style.left = `${Math.max(6, Math.min(candidate.x, host.clientWidth - 230))}px`;
        hint.style.top = `${candidate.y + h + 4}px`;
      }
      const center = new THREE.Vector2(
        candidate.x + w / 2,
        candidate.y + h / 2,
      );
      gizmo.grip(
        axis,
        side,
        worldAnchor,
        center,
        host.clientWidth,
        host.clientHeight,
        camera(),
        emphasis === boundary,
      );
      const label = button.querySelector<HTMLElement>(".slice-handle-label")!;
      const labelCenter = Math.max(
        label.offsetWidth / 2 + 6,
        Math.min(host.clientWidth - label.offsetWidth / 2 - 6, center.x),
      );
      label.style.left = `${labelCenter - candidate.x}px`;
      button.classList.toggle("label-below", candidate.y < 32);
    }
  }
  return {
    get dragging() {
      return !!drag;
    },
    set(
      next: Inspection,
      bounds: SliceLimits,
      ready: boolean,
      current = bounds,
    ) {
      state = next;
      limits = bounds;
      stepLimits = current;
      displayed = sliceView(next.ranges, bounds, current);
      available = ready;
      const active = available && state.tool === "slices";
      if (!active && drag) finish(true);
      if (!active && layer.contains(document.activeElement))
        document
          .getElementById("tool-navigation")
          ?.focus({ preventScroll: true });
      layer.hidden = !active;
      update();
    },
    update,
    dispose() {
      finish(true);
      layer.remove();
      gizmo.dispose();
    },
  };
}
