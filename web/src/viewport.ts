import { createMarkerScene, type MarkerScene } from "./marker-scene";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  createSignedViewHelper,
  createSceneAxes,
  type AxisColors,
} from "./orientation";
import {
  createScene,
  type PreparedAssets,
  type SceneBlock,
  type SceneHandle,
} from "block-model-renderer";
import type { Snapshot, SliceRanges, PlacedBlock, Position } from "./types";
import {
  cellBounds,
  placeholderScene,
  spatialHelpers,
  type RegionTarget,
} from "./spatial";
import { isPlaceholder } from "./substitutions";
import { createSliceHandles } from "./slice-handles";
import {
  createSliceCompositor,
  nearestContextSurface,
} from "./slice-compositor";
import type { Inspection, SliceLimits, Axis, Endpoint } from "./slice-state";

const inSlice = (block: { pos: Position }, ranges: SliceRanges) =>
  block.pos.every(
    (value, axis) =>
      !ranges[axis] || (value >= ranges[axis]![0] && value <= ranges[axis]![1]),
  );
const sceneBlocks = (blocks: PlacedBlock[], overlay = false): SceneBlock[] =>
  blocks.map((block) => ({
    id: block.state.id,
    properties: block.state.properties,
    pos: block.pos,
    overlay,
  }));

function markerColors() {
  const styles = getComputedStyle(document.documentElement);
  const color = (token: string) => styles.getPropertyValue(token).trim();
  return {
    added: color("--added"),
    removed: color("--removed"),
    ink: color("--text"),
    surface: color("--surface"),
    warning: color("--warning"),
    warningSurface: color("--warning-soft"),
  };
}

export function createViewport(
  host: HTMLElement,
  report: (message: string) => void,
  projectionChanged: () => void = () => {},
) {
  // Keep the WebGL canvas and its overlays in the same palette as the UI.
  const styles = getComputedStyle(document.documentElement);
  const themeColor = (token: string) => styles.getPropertyValue(token).trim();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(themeColor("--canvas"));
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.append(renderer.domElement);
  const perspective = new THREE.PerspectiveCamera(42, 1, 0.05, 100000);
  const orthographic = new THREE.OrthographicCamera(-8, 8, 8, -8, 0.05, 100000);
  let camera: THREE.PerspectiveCamera | THREE.OrthographicCamera = perspective;
  camera.position.set(9, 8, 12);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.target.set(0, 1, 0);
  controls.update();
  const grid = new THREE.GridHelper(
    100,
    100,
    themeColor("--grid-major"),
    themeColor("--grid-minor"),
  );
  grid.position.y = -0.51;
  scene.add(grid);
  const axisColors: AxisColors = [
    themeColor("--removed"),
    themeColor("--added"),
    themeColor("--axis-z"),
  ];
  const axes = createSceneAxes(scene, host, axisColors);
  const content = new THREE.Group();
  scene.add(content);
  const overlayScene = new THREE.Scene();
  const outsideScene = new THREE.Scene();
  const compositor = createSliceCompositor(renderer);
  const spatial = spatialHelpers(overlayScene, host);
  let editBoundary = (_axis: Axis, _side: Endpoint, _value: number) => {};
  let restoreRanges = (_ranges: SliceRanges) => {};
  const slices = createSliceHandles(
    host,
    overlayScene,
    axisColors,
    () => camera,
    (axis, side, value) => editBoundary(axis, side, value),
    (ranges) => restoreRanges(ranges),
    (active) => {
      controls.enabled = !active;
    },
  );
  let outsideOpacity = 0;
  type Preview = {
    assets: PreparedAssets | null;
    snapshot: Snapshot;
    ranges: SliceRanges;
    highlight: boolean;
    frameAfter: boolean;
    outside: boolean;
  };
  let requested: Preview | null = null;
  let rendered: Preview | null = null;
  let building = false;
  const updating = document.getElementById("slice-updating");
  const empty = document.getElementById("slice-empty");
  const geometryMatches = (a: Preview, b: Preview) =>
    a.assets === b.assets &&
    a.snapshot === b.snapshot &&
    a.highlight === b.highlight &&
    JSON.stringify(a.ranges) === JSON.stringify(b.ranges) &&
    (!b.outside || a.outside);
  let synthetic: ReturnType<typeof placeholderScene>[] = [];
  const gizmoHost = document.createElement("div");
  gizmoHost.className = "orientation-gizmo";
  gizmoHost.title =
    "Click +X / −X, +Y / −Y, or +Z / −Z for a flat cardinal view";
  gizmoHost.setAttribute(
    "aria-label",
    "Orientation: X east/west, Y up/down, Z south/north; signed axis endpoints",
  );
  host.append(gizmoHost);
  const gizmoRenderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: true,
  });
  gizmoRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  gizmoRenderer.setSize(128, 128);
  gizmoHost.append(gizmoRenderer.domElement);
  const helper = createSignedViewHelper(
    camera,
    gizmoRenderer.domElement,
    axisColors,
  );
  let handles: SceneHandle[] = [];
  let generation = 0;
  let markerScene: MarkerScene | null = null;
  let outsideMarkerScene: MarkerScene | null = null;
  let bounds = new THREE.Box3(
    new THREE.Vector3(-2, -0.5, -2),
    new THREE.Vector3(2, 3, 2),
  );
  let orthoHeight = 12;
  let lastTime = performance.now();

  function resize() {
    const width = Math.max(1, host.clientWidth),
      height = Math.max(1, host.clientHeight);
    renderer.setSize(width, height);
    perspective.aspect = width / height;
    perspective.updateProjectionMatrix();
    orthographic.left = (-orthoHeight * width) / height / 2;
    orthographic.right = -orthographic.left;
    orthographic.top = orthoHeight / 2;
    orthographic.bottom = -orthographic.top;
    orthographic.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  function switchProjection(ortho = camera !== orthographic) {
    const next = ortho ? orthographic : perspective;
    if (next === camera) return;
    next.position.copy(camera.position);
    next.quaternion.copy(camera.quaternion);
    next.up.copy(camera.up);
    if (ortho) {
      orthoHeight = Math.max(
        1,
        camera.position.distanceTo(controls.target) *
          2 *
          Math.tan(THREE.MathUtils.degToRad(perspective.fov / 2)),
      );
      orthographic.zoom = 1;
    }
    camera = next;
    controls.object = next;
    helper.camera = next;
    helper.center.copy(controls.target);
    resize();
    controls.update();
    projectionChanged();
  }
  gizmoRenderer.domElement.addEventListener("pointerup", (event) => {
    switchProjection(true);
    helper.center.copy(controls.target);
    helper.handleClick(event);
  });
  function frame(box = bounds) {
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const radius = Math.max(2, size.length() / 2);
    const direction = camera.position.clone().sub(controls.target).normalize();
    if (!direction.lengthSq()) direction.set(1, 0.8, 1).normalize();
    controls.target.copy(center);
    camera.position
      .copy(center)
      .addScaledVector(
        direction,
        (radius / Math.sin(THREE.MathUtils.degToRad(perspective.fov / 2))) *
          1.15,
      );
    orthoHeight = radius * 2.5;
    orthographic.zoom = 1;
    for (const c of [perspective, orthographic]) {
      c.far = Math.max(100000, radius * 20);
      c.near = Math.max(0.01, radius / 100000);
      c.updateProjectionMatrix();
    }
    resize();
    controls.update();
  }
  function clear() {
    generation++;
    markerScene?.dispose();
    markerScene = null;
    outsideMarkerScene = null;
    requested = rendered = null;
    if (empty) empty.hidden = true;
    if (updating) updating.hidden = true;
    for (const handle of handles) handle.dispose();
    handles = [];
    synthetic.forEach((h) => h.dispose());
    synthetic = [];
  }

  function frameBounds(
    snapshot: Snapshot,
    ranges: SliceRanges,
    highlight: boolean,
  ) {
    const box = new THREE.Box3(),
      full = new THREE.Box3();
    for (const block of [...snapshot.blocks, ...snapshot.markers]) {
      const cell = cellBounds({ min: block.pos, max: block.pos });
      if ("quantity" in block) cell.max.y += 0.6;
      full.union(cell);
      if (inSlice(block, ranges)) box.union(cell);
    }
    if (empty)
      empty.hidden =
        !box.isEmpty() || !(snapshot.blocks.length + snapshot.markers.length);
    if (box.isEmpty() && highlight) {
      for (const item of snapshot.markers_removed)
        if (inSlice(item, ranges)) {
          const ghost = cellBounds({ min: item.pos, max: item.pos });
          ghost.max.y += 0.6;
          box.union(ghost);
        }
    }
    bounds = !box.isEmpty()
      ? box
      : !full.isEmpty()
        ? full
        : cellBounds({ min: [-1, 0, -1], max: [1, 1, 1] });
  }

  function show(
    assets: PreparedAssets | null,
    snapshot: Snapshot,
    ranges: SliceRanges,
    highlight: boolean,
    frameAfter = false,
    opacity = 0,
  ) {
    outsideOpacity = opacity / 100;
    frameBounds(snapshot, ranges, highlight);
    if (frameAfter) frame();
    const next: Preview = {
      assets,
      snapshot,
      ranges: structuredClone(ranges),
      highlight,
      frameAfter: false,
      outside: opacity > 0,
    };
    if (rendered && geometryMatches(rendered, next) && !building) return;
    // Cancel obsolete guide/step builds, but never repeatedly cancel the same
    // snapshot during dragging: a completed textured slice must reach the screen
    // before we build the latest pending position.
    if (
      requested &&
      (requested.snapshot !== snapshot || requested.assets !== assets)
    )
      generation++;
    requested = next;
    if (!building) void drain();
  }

  async function drain() {
    building = true;
    const indicator = window.setTimeout(() => {
      if (updating) updating.hidden = false;
    }, 120);
    while (requested) {
      const request = requested;
      if (rendered && geometryMatches(rendered, request)) {
        requested = null;
        break;
      }
      await build(request);
      if (requested === request) requested = null;
    }
    window.clearTimeout(indicator);
    if (updating) updating.hidden = true;
    building = false;
  }

  async function build(request: Preview) {
    const { assets, snapshot, ranges, highlight } = request;
    const ticket = generation;
    const canceled = () => ticket !== generation;
    report("Building preview…");
    const next: SceneHandle[] = [];
    let nextItems: MarkerScene | null = null;
    let nextOutside: MarkerScene | null = null;
    const helpers: ReturnType<typeof placeholderScene>[] = [];
    const attach: {
      group: THREE.Group;
      parent: THREE.Group | THREE.Scene;
      model: boolean;
    }[] = [];
    async function model(
      blocks: PlacedBlock[],
      parent: THREE.Group | THREE.Scene,
      context = false,
    ) {
      const placeholders = blocks.filter((b) => isPlaceholder(b.state.id));
      if (placeholders.length) {
        const helper = placeholderScene(placeholders);
        const release = context
          ? nearestContextSurface(helper.group)
          : () => {};
        helpers.push({
          group: helper.group,
          dispose() {
            release();
            helper.dispose();
          },
        });
        attach.push({ group: helper.group, parent, model: false });
      }
      const concrete = blocks.filter((b) => !isPlaceholder(b.state.id));
      if (!assets || !concrete.length || canceled()) return;
      const handle = await createScene(assets, sceneBlocks(concrete), {
        lighting: "item",
        animate: false,
        optimize: true,
        technical: true,
        shouldCancel: canceled,
      });
      if (!handle) return;
      const release = context ? nearestContextSurface(handle.group) : () => {};
      next.push({
        ...handle,
        dispose() {
          release();
          handle.dispose();
        },
      });
      attach.push({ group: handle.group, parent, model: true });
    }
    try {
      const visibleBlocks = snapshot.blocks.filter((block) =>
        inSlice(block, ranges),
      );
      await model(visibleBlocks, content);
      if (request.outside && !canceled())
        await model(
          snapshot.blocks.filter((block) => !inSlice(block, ranges)),
          outsideScene,
          true,
        );
      if (highlight && !canceled()) {
        for (const [blocks, color, removed] of [
          [snapshot.added, themeColor("--overlay-added"), false],
          [snapshot.removed, themeColor("--overlay-removed"), true],
        ] as const) {
          const visible = blocks.filter((block) => inSlice(block, ranges));
          const markers = visible.filter((b) => isPlaceholder(b.state.id));
          if (markers.length) {
            const helper = placeholderScene(markers, color);
            helpers.push(helper);
            attach.push({
              group: helper.group,
              parent: overlayScene,
              model: false,
            });
          }
          const concrete = visible.filter((b) => !isPlaceholder(b.state.id));
          if (!assets || !concrete.length || canceled()) continue;
          const overlay = await createScene(
            assets,
            sceneBlocks(concrete, true),
            {
              lighting: "off",
              animate: false,
              optimize: true,
              shouldCancel: canceled,
            },
          );
          if (!overlay) continue;
          const overlayMaterials: THREE.Material[] = [];
          overlay.group.traverse((object) => {
            if (!(object instanceof THREE.Mesh)) return;
            const old = Array.isArray(object.material)
              ? object.material
              : [object.material];
            object.material = new THREE.MeshBasicMaterial({
              color,
              transparent: true,
              opacity: removed ? 0.8 : 0.95,
              wireframe: true,
              depthTest: false,
              depthWrite: false,
            });
            overlayMaterials.push(object.material);
            object.renderOrder = removed ? 21 : 22;
            for (const material of old) material.dispose();
          });
          next.push({
            ...overlay,
            dispose() {
              overlayMaterials.forEach((material) => material.dispose());
              overlay.dispose();
            },
          });
          attach.push({
            group: overlay.group,
            parent: overlayScene,
            model: true,
          });
        }
      }
      nextItems = await createMarkerScene(
        assets,
        snapshot,
        ranges,
        highlight,
        markerColors(),
        canceled,
      );
      if (request.outside && !canceled()) {
        const outsideItems = snapshot.markers.filter(
          (item) => !inSlice(item, ranges),
        );
        nextOutside = await createMarkerScene(
          assets,
          {
            ...snapshot,
            markers: outsideItems,
            markers_added: [],
            markers_removed: [],
          },
          [null, null, null],
          false,
          markerColors(),
          canceled,
        );
        const context = nextOutside;
        const release = nearestContextSurface(context.group);
        helpers.push({
          group: context.group,
          dispose() {
            release();
            context.dispose();
          },
        });
        attach.push({
          group: context.group,
          parent: outsideScene,
          model: false,
        });
      }
      if (canceled()) {
        nextItems.dispose();
        next.forEach((handle) => handle.dispose());
        helpers.forEach((h) => h.dispose());
        return;
      }
      handles.forEach((h) => h.dispose());
      synthetic.forEach((h) => h.dispose());
      handles = next;
      synthetic = helpers;
      markerScene?.dispose();
      markerScene = nextItems;
      outsideMarkerScene = nextOutside;
      overlayScene.add(markerScene.group);
      for (const { group, parent, model } of attach) {
        if (model) group.scale.setScalar(1 / 16);
        parent.add(group);
      }
      scene.updateMatrixWorld(true);
      outsideScene.updateMatrixWorld(true);
      overlayScene.updateMatrixWorld(true);
      grid.position.y = bounds.min.y - 0.015;
      axes.setFloor(grid.position.y);
      rendered = request;
      const itemCount = snapshot.markers
        .filter((marker) => marker.kind === "item")
        .reduce((sum, item) => sum + item.quantity, 0);
      const mobCount = snapshot.markers
        .filter((marker) => marker.kind === "mob")
        .reduce((sum, marker) => sum + marker.quantity, 0);
      const warnings = [
        ...new Map([
          ...markerScene.warnings,
          ...(outsideMarkerScene?.warnings ?? []),
        ]),
      ].map(([id, reason]) => `${id}: ${reason}`);
      report(
        [
          `${snapshot.blocks.length.toLocaleString()} blocks · ${itemCount.toLocaleString()} items${mobCount ? ` · ${mobCount.toLocaleString()} mobs` : ""}`,
          warnings.length ? `Marker assets: ${warnings.join("; ")}` : "",
        ]
          .filter(Boolean)
          .join(" · "),
      );
    } catch (error) {
      nextItems?.dispose();
      next.forEach((h) => h.dispose());
      helpers.forEach((h) => h.dispose());
      if (!canceled())
        report(
          `Preview error: ${error instanceof Error ? error.message : String(error)}`,
        );
    }
  }
  renderer.setAnimationLoop((time) => {
    const dt = Math.min(0.1, (time - lastTime) / 1000);
    lastTime = time;
    if (helper.animating && !slices.dragging) {
      helper.update(dt);
      controls.target.copy(helper.center);
    } else if (!slices.dragging) controls.update();
    for (const handle of handles) handle.sortTranslucent(camera);
    camera.updateMatrixWorld(true);
    markerScene?.update(camera, host.clientHeight);
    outsideMarkerScene?.update(camera, host.clientHeight);
    compositor.render(
      scene,
      outsideScene,
      overlayScene,
      camera,
      outsideOpacity,
    );
    slices.update();
    spatial.update(camera);
    axes.update(camera);
    helper.center.copy(controls.target);
    helper.render(gizmoRenderer);
  });
  resize();
  return {
    show,
    inspection(
      state: Inspection,
      limits: SliceLimits,
      available: boolean,
      current = limits,
    ) {
      outsideOpacity = state.outsideOpacity / 100;
      slices.set(state, limits, available, current);
    },
    onBoundary(edit: typeof editBoundary, restore: typeof restoreRanges) {
      editBoundary = edit;
      restoreRanges = restore;
    },
    frame,
    frameRegion(target: RegionTarget) {
      frame(cellBounds(target));
    },
    origin: spatial.origin,
    reference: spatial.reference,
    clear,
    switchProjection,
    get orthographic() {
      return camera === orthographic;
    },
    dispose() {
      clear();
      slices.dispose();
      compositor.dispose();
      spatial.dispose();
      axes.dispose();
      observer.disconnect();
      renderer.setAnimationLoop(null);
      controls.dispose();
      helper.dispose();
      renderer.dispose();
      gizmoRenderer.dispose();
      grid.geometry.dispose();
      (grid.material as THREE.Material).dispose();
    },
  };
}

export function createThumbnailRenderer() {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    preserveDrawingBuffer: true,
    alpha: true,
  });
  renderer.setSize(240, 136);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-5, 5, 3, -3, 0.1, 100000);
  return async function thumbnail(
    assets: PreparedAssets | null,
    snapshot: Snapshot,
    canceled: () => boolean,
  ) {
    const markers = placeholderScene(
      snapshot.blocks.filter((b) => isPlaceholder(b.state.id)),
    );
    let handle: SceneHandle | null = null;
    let items: MarkerScene | null = null;
    try {
      handle = assets
        ? await createScene(
            assets,
            sceneBlocks(
              snapshot.blocks.filter((b) => !isPlaceholder(b.state.id)),
            ),
            {
              lighting: "item",
              animate: false,
              optimize: true,
              technical: true,
              shouldCancel: canceled,
            },
          )
        : null;
      items = await createMarkerScene(
        assets,
        snapshot,
        [null, null, null],
        false,
        markerColors(),
        canceled,
      );
      if (canceled()) return null;
      handle?.group.scale.setScalar(1 / 16);
      if (handle) scene.add(handle.group);
      scene.add(markers.group);
      scene.add(items.group);
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3();
      if (handle) box.union(new THREE.Box3().setFromObject(handle.group));
      if (snapshot.blocks.some((b) => isPlaceholder(b.state.id)))
        box.union(new THREE.Box3().setFromObject(markers.group));
      if (items.group.children.length) box.union(items.bounds);
      const center = box.isEmpty()
        ? new THREE.Vector3()
        : box.getCenter(new THREE.Vector3());
      const radius = box.isEmpty()
        ? 2
        : Math.max(1, box.getSize(new THREE.Vector3()).length() / 2);
      camera.position
        .copy(center)
        .add(
          new THREE.Vector3(1, 0.85, 1.25)
            .normalize()
            .multiplyScalar(radius * 4),
        );
      camera.lookAt(center);
      camera.top = radius * 1.2;
      camera.bottom = -camera.top;
      camera.right = (camera.top * 240) / 136;
      camera.left = -camera.right;
      camera.updateProjectionMatrix();
      handle?.sortTranslucent(camera);
      camera.updateMatrixWorld(true);
      items.update(camera, 136, 14);
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL();
    } finally {
      handle?.dispose();
      items?.dispose();
      markers.dispose();
    }
  };
}
