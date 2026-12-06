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
import type { Snapshot, SliceRanges, PlacedBlock } from "./types";
import {
  cellBounds,
  placeholderScene,
  spatialHelpers,
  type RegionTarget,
} from "./spatial";
import { isPlaceholder } from "./substitutions";

const inSlice = (block: PlacedBlock, ranges: SliceRanges) =>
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
  const spatial = spatialHelpers(scene, host);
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
    for (const handle of handles) handle.dispose();
    handles = [];
    synthetic.forEach((h) => h.dispose());
    synthetic = [];
  }

  async function show(
    assets: PreparedAssets | null,
    snapshot: Snapshot,
    ranges: SliceRanges,
    highlight: boolean,
    frameAfter = false,
  ) {
    const ticket = ++generation;
    const canceled = () => ticket !== generation;
    report("Building preview…");
    const next: SceneHandle[] = [];
    const helpers: ReturnType<typeof placeholderScene>[] = [];
    try {
      const visibleBlocks = snapshot.blocks.filter((block) =>
        inSlice(block, ranges),
      );
      const unassigned = visibleBlocks.filter((b) => isPlaceholder(b.state.id));
      if (unassigned.length) helpers.push(placeholderScene(unassigned));
      const base = assets
        ? await createScene(
            assets,
            sceneBlocks(
              visibleBlocks.filter((b) => !isPlaceholder(b.state.id)),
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
      if (base) next.push(base);
      if (highlight && !canceled()) {
        for (const [blocks, color, removed] of [
          [snapshot.added, themeColor("--overlay-added"), false],
          [snapshot.removed, themeColor("--overlay-removed"), true],
        ] as const) {
          const visible = blocks.filter((block) => inSlice(block, ranges));
          if (!visible.length) continue;
          const markers = visible.filter((b) => isPlaceholder(b.state.id));
          if (markers.length) helpers.push(placeholderScene(markers, color));
          const overlay = assets
            ? await createScene(
                assets,
                sceneBlocks(
                  visible.filter((b) => !isPlaceholder(b.state.id)),
                  true,
                ),
                {
                  lighting: "off",
                  animate: false,
                  optimize: true,
                  shouldCancel: canceled,
                },
              )
            : null;
          if (!overlay) continue;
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
            object.renderOrder = removed ? 21 : 22;
            for (const material of old) material.dispose();
          });
          next.push(overlay);
        }
      }
      if (canceled()) {
        next.forEach((handle) => handle.dispose());
        helpers.forEach((h) => h.dispose());
        return;
      }
      for (const handle of handles) handle.dispose();
      synthetic.forEach((h) => h.dispose());
      synthetic = helpers;
      handles = next;
      for (const handle of handles) {
        handle.group.scale.setScalar(1 / 16);
        content.add(handle.group);
      }
      for (const h of synthetic) content.add(h.group);
      content.updateMatrixWorld(true);
      const box = new THREE.Box3();
      for (const block of visibleBlocks)
        box.union(cellBounds({ min: block.pos, max: block.pos }));
      bounds = box.isEmpty()
        ? cellBounds({ min: [-1, 0, -1], max: [1, 1, 1] })
        : box;
      grid.position.y = bounds.min.y - 0.015;
      axes.setFloor(grid.position.y);
      if (frameAfter) frame();
      report(`${snapshot.blocks.length.toLocaleString()} blocks`);
    } catch (error) {
      next.forEach((handle) => handle.dispose());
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
    if (helper.animating) {
      helper.update(dt);
      controls.target.copy(helper.center);
    } else controls.update();
    for (const handle of handles) handle.sortTranslucent(camera);
    renderer.render(scene, camera);
    spatial.update(camera);
    axes.update(camera);
    helper.center.copy(controls.target);
    helper.render(gizmoRenderer);
  });
  resize();
  return {
    show,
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
      if (canceled()) return null;
      handle?.group.scale.setScalar(1 / 16);
      if (handle) scene.add(handle.group);
      scene.add(markers.group);
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3();
      if (handle) box.union(new THREE.Box3().setFromObject(handle.group));
      if (snapshot.blocks.some((b) => isPlaceholder(b.state.id)))
        box.union(new THREE.Box3().setFromObject(markers.group));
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
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL();
    } finally {
      handle?.dispose();
      markers.dispose();
    }
  };
}
