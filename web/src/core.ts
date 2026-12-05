import init, {
  load_source,
  select_step,
  preview_step,
  catalog,
  block_properties,
  parse_text,
} from "./generated/mcguide_wasm";
import type { CatalogEntry, Compilation, Snapshot, TextToken } from "./types";

export async function initializeCore() {
  await init();
  return {
    compile: (source: string) => load_source(source) as Compilation,
    select: (index: number) => select_step(index) as Snapshot,
    preview: (index: number) => preview_step(index) as Snapshot,
    catalog: catalog() as CatalogEntry[],
    text: (text: string) => parse_text(text) as TextToken[],
    properties: (id: string) =>
      (block_properties(id) ?? {}) as Record<string, string[]>,
  };
}
export type Core = Awaited<ReturnType<typeof initializeCore>>;
