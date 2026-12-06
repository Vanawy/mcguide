import init, {
  catalog,
  block_properties,
  parse_text,
  normalize_block,
} from "./generated/mcguide_wasm";
import type {
  BlockState,
  CatalogEntry,
  PreparedGuide,
  ReaderChoices,
  ResourceSummary,
  Snapshot,
  TextToken,
} from "./types";

/** Choice identity is browser freshness metadata, attached after the worker reply. */
export interface ReaderSnapshot extends Snapshot {
  readonly choices: ReaderChoices;
}

async function readerSnapshot(
  worker: ReturnType<typeof session>,
  kind: "select" | "preview",
  index: number,
  choices: ReaderChoices,
): Promise<ReaderSnapshot> {
  const snapshot = await worker.call<Snapshot>(kind, { index, choices });
  return Object.assign(snapshot, { choices });
}

function session() {
  const worker = new Worker(new URL("./core.worker.ts", import.meta.url), {
    type: "module",
  });
  let next = 0;
  let closed = false;
  const pending = new Map<
    number,
    { resolve: (value: unknown) => void; reject: (error: unknown) => void }
  >();
  function close() {
    closed = true;
    worker.terminate();
    for (const p of pending.values())
      p.reject(new DOMException("Canceled", "AbortError"));
    pending.clear();
  }
  worker.onmessage = ({ data }) => {
    const p = pending.get(data.id);
    if (!p) return;
    pending.delete(data.id);
    data.error ? p.reject(new Error(data.error)) : p.resolve(data.result);
  };
  worker.onerror = () => {
    for (const p of pending.values())
      p.reject(new Error("Rust background processing failed."));
    close();
  };
  return {
    close,
    call<T>(kind: string, values: Record<string, unknown> = {}) {
      return new Promise<T>((resolve, reject) => {
        if (closed) {
          reject(new DOMException("Canceled", "AbortError"));
          return;
        }
        const id = ++next;
        pending.set(id, { resolve: (value) => resolve(value as T), reject });
        worker.postMessage({ id, kind, ...values });
      });
    },
  };
}

/** Registry lookups stay synchronous; compilation and ECS jobs run in workers.
 * A prepared worker becomes active only when its matching source is accepted. */
export async function initializeCore() {
  await init();
  let active: ReturnType<typeof session> | undefined;
  return {
    clear() {
      active?.close();
      active = undefined;
    },
    prepare(source: string, budget = 100000, migrate = false) {
      const candidate = session();
      return {
        result: candidate.call<PreparedGuide>("load", {
          source,
          budget,
          migrate,
        }),
        select: (index: number, choices: ReaderChoices = {}) =>
          readerSnapshot(candidate, "select", index, choices),
        activate() {
          if (active !== candidate) {
            active?.close();
            active = candidate;
          }
        },
        cancel() {
          if (active !== candidate) candidate.close();
        },
      };
    },
    select: (index: number, choices: ReaderChoices = {}) =>
      readerSnapshot(active!, "select", index, choices),
    preview: (index: number, choices: ReaderChoices = {}) =>
      readerSnapshot(active!, "preview", index, choices),
    resources: (choices: ReaderChoices, temporary: boolean) =>
      active!.call<ResourceSummary>("resources", { choices, temporary }),
    catalog: catalog() as CatalogEntry[],
    text: (text: string) => parse_text(text) as TextToken[],
    properties: (id: string) =>
      (block_properties(id) ?? {}) as Record<string, string[]>,
    normalize: (state: BlockState) => normalize_block(state) as BlockState,
  };
}
export type Core = Awaited<ReturnType<typeof initializeCore>>;
export type CoreJob = ReturnType<Core["prepare"]>;
