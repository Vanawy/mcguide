import { mobHeadItem, villagerHead } from "./mob-models";
import * as THREE from "three";
import {
  configure,
  prepareAssets,
  renderBlock,
  renderItem,
  renderModel,
  disposeCache,
  type PreparedAssets,
} from "block-model-renderer";
import supplementalAssetsUrl from "block-model-renderer/assets.zip?url";
import type { CatalogEntry, TextToken } from "./types";
import { ASSET_VERSION } from "./official-assets";

configure({ THREE, assetsUrl: supplementalAssetsUrl });
export const placeholder = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><path fill="#d6dfe4" d="m16 3 12 7v13l-12 7-12-7V10z"/><path fill="none" stroke="#596773" stroke-width="2" d="m4 10 12 7 12-7M16 17v13"/></svg>')}`;
export const unassignedIcon = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><path fill="#e6edf1" stroke="#526a80" d="M3 3h26v26H3z"/><path fill="#91a3b4" d="M4 4h12v12H4zm12 12h12v12H16z"/></svg>')}`;

export function createAssets() {
  let current: PreparedAssets | null = null;
  let revision = 0;
  const icons = new Map<string, Promise<string>>();
  type Reference = Extract<TextToken, { type: "reference" }>;
  let textOptions: {
    material?: (token: Reference) => Reference & { none?: boolean };
    coordinate?: (
      token: Extract<TextToken, { type: "coordinate" }>,
    ) => HTMLElement;
  } = {};

  async function prepare(base: File, packs: File[]) {
    // First pack wins. The UI lists overlays from highest to lowest priority.
    const prepared = await prepareAssets([...packs, base], {
      cache: true,
      version: ASSET_VERSION,
      defaults: "game",
    });
    return prepared;
  }
  function activate(prepared: PreparedAssets) {
    const previous = current;
    current = prepared;
    revision++;
    icons.clear();
    return previous;
  }
  function icon(
    entry: Pick<CatalogEntry, "id"> & { kind: string },
  ): Promise<string> {
    if (entry.kind === "placeholder") return Promise.resolve(unassignedIcon);
    const assets = current;
    if (!assets || entry.kind === "unknown")
      return Promise.resolve(placeholder);
    const key = `${revision}:${entry.kind}:${entry.id}`;
    const existing = icons.get(key);
    if (existing) return existing;
    const pending = (async () => {
      try {
        const args = {
          id: entry.id,
          assets,
          width: 40,
          height: 40,
          animated: false as const,
        };
        const mobHead =
          entry.kind === "mob" ? mobHeadItem(entry.id) : undefined;
        if (
          entry.kind === "mob" &&
          entry.id !== "minecraft:villager" &&
          !mobHead
        )
          return placeholder;
        const rendered = await (entry.kind === "mob"
          ? mobHead
            ? renderItem({ ...args, id: mobHead })
            : renderModel({
                ...args,
                model: { ...villagerHead, ignore_atlas_restrictions: true },
              })
          : entry.kind === "item"
            ? renderItem(args)
            : renderBlock(args));
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 40;
        const context = canvas.getContext("2d");
        if (!context) return placeholder;
        context.drawImage(rendered, 0, 0, 40, 40);
        return canvas.toDataURL();
      } catch {
        return placeholder;
      }
    })();
    if (icons.size >= 512) icons.delete(icons.keys().next().value!);
    icons.set(key, pending);
    return pending;
  }
  function image(
    entry: Pick<CatalogEntry, "id"> & { kind: string },
    label = "",
  ) {
    const img = document.createElement("img");
    img.className = "block-icon";
    img.alt = label;
    img.src = placeholder;
    void icon(entry).then((src) => {
      img.src = src;
    });
    return img;
  }
  function text(container: HTMLElement, tokens: TextToken[]) {
    container.replaceChildren();
    for (const token of tokens) {
      if (token.type === "text")
        container.append(document.createTextNode(token.text));
      else if (token.type === "coordinate") {
        container.append(
          textOptions.coordinate?.(token) ??
            document.createTextNode(token.label),
        );
      } else {
        const material = textOptions.material?.(token) ?? token;
        const span = document.createElement("span");
        span.className = `material-reference${material.known ? "" : " unknown"}`;
        span.title = material.kind === "mob" ? `Mob: ${token.id}` : token.id;
        span.append(document.createTextNode(material.label));
        if (!("none" in material && material.none))
          span.append(image(material, material.kind === "mob" ? "mob" : ""));
        container.append(span);
      }
    }
  }
  return {
    prepare,
    activate,
    icon,
    image,
    text,
    configureText(options: typeof textOptions) {
      textOptions = options;
    },
    get current() {
      return current;
    },
    get revision() {
      return revision;
    },
    dispose: disposeCache,
  };
}
export type Assets = ReturnType<typeof createAssets>;
