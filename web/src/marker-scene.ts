import { mobReferences } from "./mob-models";
import * as THREE from "three";
import {
  loadModel,
  parseItemDefinition,
  readTexture,
  readFile,
  resolveModelData,
  type PreparedAssets,
} from "block-model-renderer";
import type {
  MarkerAnchor,
  PlacedMarker,
  Snapshot,
  SliceRanges,
} from "./types";
import { insideSlices } from "./spatial";

export interface MarkerColors {
  added: string;
  removed: string;
  ink: string;
  surface: string;
  warning: string;
  warningSurface: string;
}

const key = (item: MarkerAnchor) =>
  `${item.pos.join(",")}:${item.kind}:${item.id}`;
const itemName = (id: string) =>
  id.replace(/^minecraft:/, "").replaceAll("_", " ");

/** View-only slots include future/removed types, so step navigation cannot shuffle them. */
export function markerLayout(anchors: MarkerAnchor[]) {
  const cells = new Map<string, MarkerAnchor[]>();
  for (const anchor of anchors) {
    const cell = anchor.pos.join(",");
    const entries = cells.get(cell) ?? [];
    entries.push(anchor);
    cells.set(cell, entries);
  }
  const layout = new Map<string, { position: THREE.Vector3; size: number }>();
  for (const entries of cells.values()) {
    entries.sort(
      (a, b) => a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id),
    );
    const columns = Math.ceil(Math.sqrt(entries.length));
    const rows = Math.ceil(entries.length / columns);
    const spacing = Math.min(0.44, 0.85 / columns);
    entries.forEach((entry, index) =>
      layout.set(key(entry), {
        position: new THREE.Vector3(
          entry.pos[0] + ((index % columns) - (columns - 1) / 2) * spacing,
          entry.pos[1] + 0.78,
          entry.pos[2] +
            (Math.floor(index / columns) - (rows - 1) / 2) * spacing,
        ),
        size: spacing * 0.85,
      }),
    );
  }
  return layout;
}

/** The dependency silently replaces missing parents and drops their source IDs.
 * Check file presence first so asset failures remain visible to the guide reader. */
async function verifyModelSource(assets: PreparedAssets, model: unknown) {
  const visited = new Set<string>();
  while (model) {
    if (typeof model === "string") {
      if (model.replace(/^minecraft:/, "").startsWith("builtin/")) return;
      if (visited.has(model)) throw new Error("circular model parents");
      visited.add(model);
      const [namespace, path] = model.includes(":")
        ? model.split(":")
        : ["minecraft", model];
      const file = await readFile(
        assets,
        `assets/${namespace}/models/${path}.json`,
      );
      if (!file) throw new Error("missing model or parent");
      model = JSON.parse(new TextDecoder().decode(file));
    } else if (typeof model === "object" && "parent" in model) {
      model = model.parent;
    } else return;
  }
}

function meshes(root: THREE.Object3D, visit: (mesh: THREE.Mesh) => void) {
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) visit(object);
  });
}
function release(roots: THREE.Object3D[], geometries: boolean) {
  const geometry = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  for (const root of roots)
    root.traverse((object) => {
      if (!(
        object instanceof THREE.Mesh || object instanceof THREE.LineSegments
      ))
        return;
      if (geometries) geometry.add(object.geometry);
      for (const material of Array.isArray(object.material)
        ? object.material
        : [object.material])
        materials.add(material);
    });
  geometry.forEach((resource) => resource.dispose());
  materials.forEach((resource) => resource.dispose());
}
function placeholder(colors: MarkerColors) {
  const group = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 0.25),
    new THREE.MeshBasicMaterial({ color: colors.warningSurface }),
  );
  group.add(box);
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(box.geometry),
    new THREE.LineBasicMaterial({ color: colors.warning, depthTest: false }),
  );
  group.add(edges);
  return group;
}

function badge(text: string, color: string, surface: string) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  ctx.font = "600 24px system-ui";
  canvas.width = Math.ceil(ctx.measureText(text).width) + 24;
  canvas.height = 38;
  ctx.font = "600 24px system-ui";
  ctx.fillStyle = surface;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = color;
  ctx.textBaseline = "middle";
  ctx.fillText(text, 12, 19);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  });
  const sprite = new THREE.Sprite(material);
  sprite.renderOrder = 44;
  return {
    sprite,
    aspect: canvas.width / canvas.height,
    dispose() {
      texture.dispose();
      material.dispose();
    },
  };
}

/** Real item geometry uses the item-definition pipeline; createScene is block-only.
 * Placements share template geometry/materials; diff wireframes own theirs.
 * Avoid ShaderMaterial.clone(), which also clones texture uniforms. Texture
 * lifetimes remain with the prepared-assets cache. */
export async function createMarkerScene(
  assets: PreparedAssets | null,
  snapshot: Snapshot,
  ranges: SliceRanges,
  highlight: boolean,
  colors: MarkerColors,
  canceled: () => boolean,
) {
  const group = new THREE.Group();
  const templates = new Map<string, THREE.Group>();
  const billboards: THREE.Group[] = [];
  const facingRotation = new THREE.Quaternion();
  const cameraRotation = new THREE.Quaternion();
  const lightDirections = new Map<THREE.Vector3, THREE.Vector3>();
  const named = new Set<string>();
  const warnings = new Map<string, string>();
  const labels: (ReturnType<typeof badge> & {
    anchor: THREE.Vector3;
    row: number;
  })[] = [];
  const layout = markerLayout(snapshot.marker_anchors);
  const live = new Map(
    snapshot.markers
      .filter((i) => insideSlices(i.pos, ranges))
      .map((i) => [key(i), i]),
  );
  const additions = new Map(
    (highlight ? snapshot.markers_added : [])
      .filter((i) => insideSlices(i.pos, ranges))
      .map((i) => [key(i), i]),
  );
  const removals = new Map(
    (highlight ? snapshot.markers_removed : [])
      .filter((i) => insideSlices(i.pos, ranges))
      .map((i) => [key(i), i]),
  );
  const all = new Map([...live, ...additions, ...removals]);
  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    group.removeFromParent();
    release([group, ...templates.values()], true);
    labels.forEach((label) => label.dispose());
    group.clear();
  }
  async function template(entry: MarkerAnchor) {
    const { id, kind } = entry;
    const templateKey = `${kind}:${id}`;
    const existing = templates.get(templateKey);
    if (existing) return existing;
    let root = new THREE.Group();
    try {
      if (!assets) throw new Error("load Minecraft assets");
      const references =
        kind === "mob"
          ? await mobReferences(assets, id)
          : await parseItemDefinition(assets, id, { display: "fixed" });
      if (references === null) {
        named.add(templateKey);
        root = placeholder({
          ...colors,
          warning: colors.ink,
          warningSurface: colors.surface,
        });
        templates.set(templateKey, root);
        return root;
      }
      if (!references.length) throw new Error("no static model");
      for (const reference of references) {
        await verifyModelSource(assets, reference.model);
        const model = await resolveModelData(assets, reference);
        if (String(model.model).includes("block-model-renderer:missing"))
          throw new Error("missing model");
        for (const texture of new Set(Object.values(model.textures ?? {}))) {
          if (
            typeof texture === "string" &&
            texture.includes("block-model-renderer:missing")
          )
            throw new Error("unsupported model");
          if (typeof texture !== "string" || texture.startsWith("#")) continue;
          const [namespace, path] = texture.includes(":")
            ? texture.split(":")
            : ["minecraft", texture];
          if (
            !(await readTexture(
              assets,
              `assets/${namespace}/textures/${path}.png`,
            ))
          )
            throw new Error("missing texture");
        }
        const part = await loadModel(assets, model, {
          display: kind === "mob" ? "none" : "fixed",
          lighting: "item",
          animate: false,
        });
        root.add(part);
        if (
          String(part.userData.model?.model).includes(
            "block-model-renderer:missing",
          )
        )
          throw new Error("unsupported model");
      }
      const box = new THREE.Box3().setFromObject(root);
      if (box.isEmpty() || box.getSize(new THREE.Vector3()).lengthSq() === 0)
        throw new Error("empty model");
      root.position.sub(box.getCenter(new THREE.Vector3()));
      const normalized = new THREE.Group();
      normalized.add(root);
      normalized.scale.setScalar(
        1 / Math.max(...box.getSize(new THREE.Vector3()).toArray()),
      );
      root = normalized;
    } catch (error) {
      release([root], true);
      root = placeholder(colors);
      warnings.set(
        templateKey,
        error instanceof Error ? error.message : String(error),
      );
    }
    // loadModel owns these materials per template. Keep its item-light vectors
    // in the same camera-relative frame as the marker, without cloning textures.
    meshes(root, (mesh) => {
      for (const material of Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material]) {
        if (!(material instanceof THREE.ShaderMaterial)) continue;
        for (const name of ["light0", "light1", "shadeOverride"]) {
          const direction = material.uniforms[name]?.value;
          if (
            direction instanceof THREE.Vector3 &&
            !lightDirections.has(direction)
          )
            lightDirections.set(direction, direction.clone());
        }
      }
    });
    templates.set(templateKey, root);
    return root;
  }
  try {
    let index = 0;
    for (const [idKey, item] of all) {
      if (canceled()) break;
      if (++index % 64 === 0)
        await new Promise((resolve) => setTimeout(resolve, 0));
      const original = await template(item);
      if (canceled()) break;
      const slot = layout.get(idKey)!;
      const instance = original.clone(true);
      const wrapper = new THREE.Group();
      wrapper.add(instance);
      const facing = new THREE.Group();
      facing.position.copy(slot.position);
      facing.add(wrapper);
      billboards.push(facing);
      wrapper.rotation.y = item.kind === "mob" ? Math.PI * 1.25 : Math.PI / 4;
      wrapper.scale.setScalar(slot.size);
      const current = live.get(idKey),
        added = additions.get(idKey),
        removed = removals.get(idKey);
      meshes(instance, (mesh) => {
        const materials = (
          Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        ).map((material) => {
          if (!current)
            return new THREE.MeshBasicMaterial({
              color: colors.removed,
              wireframe: true,
              transparent: true,
              opacity: 0.65,
              depthTest: false,
              depthWrite: false,
            });
          material.depthTest = false;
          material.depthWrite = false;
          return material;
        });
        mesh.material = Array.isArray(mesh.material) ? materials : materials[0];
        mesh.renderOrder = 40;
      });
      for (const [change, color, enlargement] of [
        [added, colors.added, 1.025],
        [removed && current, colors.removed, 1.08],
      ] as const) {
        if (!change) continue;
        const outline = original.clone(true);
        outline.scale.multiplyScalar(enlargement);
        meshes(outline, (mesh) => {
          mesh.material = new THREE.MeshBasicMaterial({
            color,
            wireframe: true,
            depthTest: false,
            depthWrite: false,
            transparent: true,
            opacity: 0.8,
          });
          mesh.renderOrder = 42;
        });
        wrapper.add(outline);
      }
      group.add(facing);
      const addLabel = (text: string, color: string, row: number) => {
        const label = badge(text, color, colors.surface);
        const anchor = slot.position.clone().add(new THREE.Vector3(0, 0.28, 0));
        label.sprite.position.copy(anchor);
        labels.push(Object.assign(label, { anchor, row }));
        group.add(label.sprite);
      };
      const nameLabel =
        named.has(`${item.kind}:${item.id}`) ||
        warnings.has(`${item.kind}:${item.id}`);
      const typeName = `${itemName(item.id)}${item.kind === "mob" ? " (mob)" : ""}`;
      if (current && (current.quantity > 1 || nameLabel))
        addLabel(
          `${nameLabel ? `${typeName} ` : ""}×${current.quantity.toLocaleString()}`,
          colors.ink,
          0,
        );
      let diffHeight = current && (current.quantity > 1 || nameLabel) ? 1 : 0;
      if (added) {
        addLabel(
          `+${added.quantity.toLocaleString()}`,
          colors.added,
          diffHeight,
        );
        diffHeight += 1;
      }
      if (removed)
        addLabel(
          `${nameLabel && !current ? `${typeName} ` : ""}−${removed.quantity.toLocaleString()}`,
          colors.removed,
          diffHeight,
        );
    }
    const bounds = new THREE.Box3();
    for (const child of group.children)
      if (!(child instanceof THREE.Sprite)) bounds.expandByObject(child);
    return {
      group,
      bounds,
      warnings,
      update(camera: THREE.Camera, height: number, pixels = 22) {
        // Keep model pose inside a camera-facing parent, so live geometry and
        // diff outlines move together without changing their authored slots.
        group.getWorldQuaternion(facingRotation).invert();
        facingRotation.multiply(camera.getWorldQuaternion(cameraRotation));
        for (const billboard of billboards)
          billboard.quaternion.copy(facingRotation);
        for (const [direction, initial] of lightDirections)
          direction.copy(initial).applyQuaternion(cameraRotation);
        for (const label of labels) {
          const point = label.anchor
            .clone()
            .applyMatrix4(camera.matrixWorldInverse);
          const scale =
            camera instanceof THREE.PerspectiveCamera
              ? (2 *
                  Math.max(camera.near, -point.z) *
                  Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) /
                height
              : camera instanceof THREE.OrthographicCamera
                ? (camera.top - camera.bottom) / camera.zoom / height
                : 0.01;
          label.sprite.position
            .copy(label.anchor)
            .addScaledVector(
              new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1),
              scale * (pixels + 4) * label.row,
            );
          label.sprite.scale.set(
            scale * pixels * label.aspect,
            scale * pixels,
            1,
          );
          label.sprite.visible = -point.z > 0;
        }
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
export type MarkerScene = Awaited<ReturnType<typeof createMarkerScene>>;
