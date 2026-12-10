import {
  parseItemDefinition,
  type ModelJson,
  type ModelReference,
  type PreparedAssets,
} from "block-model-renderer";

const heads: Readonly<Record<string, string>> = {
  "minecraft:zombie": "minecraft:zombie_head",
  "minecraft:skeleton": "minecraft:skeleton_skull",
  "minecraft:wither_skeleton": "minecraft:wither_skeleton_skull",
  "minecraft:creeper": "minecraft:creeper_head",
  "minecraft:piglin": "minecraft:piglin_head",
  "minecraft:ender_dragon": "minecraft:dragon_head",
};

/** Java cuboid UV rectangles in the 64px villager atlas, converted to model UVs.
 * These two cuboids describe only the default head/nose, not an entity renderer. */
function cuboid(
  from: number[],
  to: number[],
  u: number,
  v: number,
  width: number,
  height: number,
  depth: number,
) {
  const face = (rect: number[]) => ({
    uv: rect.map((pixel) => pixel / 4),
    texture: "#head",
  });
  return {
    from,
    to,
    faces: {
      north: face([
        u + depth,
        v + depth,
        u + depth + width,
        v + depth + height,
      ]),
      south: face([
        u + depth + width + depth,
        v + depth,
        u + depth + width + depth + width,
        v + depth + height,
      ]),
      east: face([u, v + depth, u + depth, v + depth + height]),
      west: face([
        u + depth + width,
        v + depth,
        u + depth + width + depth,
        v + depth + height,
      ]),
      up: face([u + depth, v, u + depth + width, v + depth]),
      down: face([u + depth + width, v, u + depth + width + width, v + depth]),
    },
  };
}
export const villagerHead: ModelJson = {
  gui_light: "front",
  textures: { head: "minecraft:entity/villager/villager" },
  elements: [
    cuboid([4, 8, 4], [12, 18, 12], 0, 0, 8, 10, 8),
    cuboid([7, 7, 2], [9, 11, 4], 24, 0, 2, 4, 2),
  ],
  display: {
    gui: {
      rotation: [20, 225, 0],
      translation: [0, -2, 0],
      scale: [0.85, 0.85, 0.85],
    },
  },
};

/** Null is the supported named-marker style, not an asset-load error. */
export async function mobReferences(
  assets: PreparedAssets,
  id: string,
): Promise<ModelReference[] | null> {
  if (id === "minecraft:villager")
    return [
      { type: "item", model: villagerHead, ignore_atlas_restrictions: true },
    ];
  const head = heads[id];
  return head ? parseItemDefinition(assets, head, { display: "fixed" }) : null;
}
export function mobHeadItem(id: string) {
  return heads[id];
}
