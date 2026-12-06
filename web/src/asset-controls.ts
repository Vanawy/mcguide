import type { Assets } from "./assets";
import {
  ASSET_VERSION,
  downloadOfficialAssets,
  type AssetDownloadProgress,
} from "./official-assets.ts";

type Prepared = Awaited<ReturnType<Assets["prepare"]>>;
interface StoredAssets {
  base: File;
  packs: File[];
  source?: "local" | "official";
  version?: string;
}
interface Context {
  assets: Pick<Assets, "prepare" | "dispose" | "current">;
  activate(prepared: Prepared, label: string): void;
  storage: {
    recall<T>(key: string): Promise<T | undefined>;
    remember(key: string, value: unknown): Promise<void>;
    forget(key: string): Promise<void>;
  };
  toast(message: string): void;
  download?: typeof downloadOfficialAssets;
}

/** Asset acquisition owns its browser UI and cache. Candidates cannot replace
 * the current renderer until preparation succeeds and cancellation is checked. */
export function setupAssetControls(ctx: Context) {
  const el = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById(id) as T;
  const dialog = el<HTMLDialogElement>("assets-dialog");
  const status = el("asset-status");
  const progress = el<HTMLProgressElement>("asset-progress");
  const cancel = el<HTMLButtonElement>("cancel-assets-load");
  let base: File | undefined,
    packs: File[] = [],
    source: "local" | "official" = "local";
  let task: { controller: AbortController; committed: boolean } | null = null;
  let selectionRevision = 0;

  function message(text: string, error = false) {
    status.textContent = text;
    status.classList.toggle("error", error);
  }
  function names() {
    el("base-name").textContent = base
      ? source === "official"
        ? `Official Java ${ASSET_VERSION} assets are selected.`
        : base.name
      : "Optional: choose your local client JAR or a complete asset ZIP.";
    el("pack-names").textContent = packs.length
      ? packs.map((file) => file.name).join(" · ")
      : "No overlays selected. First selected pack has highest priority.";
  }
  function busy(value: boolean) {
    for (const id of [
      "download-official-assets",
      "download-default-assets",
      "apply-assets",
      "base-file",
      "pack-files",
      "remember-assets",
      "forget-assets",
    ])
      (el(id) as HTMLButtonElement | HTMLInputElement).disabled = value;
    cancel.hidden = !value;
    cancel.disabled = false;
    progress.hidden = !value;
    if (value) progress.removeAttribute("value");
  }
  function report(update: AssetDownloadProgress) {
    if (update.phase === "download") {
      progress.max = update.total;
      progress.value = update.loaded;
      message(
        `Downloading Java ${ASSET_VERSION}: ${(update.loaded / 1e6).toFixed(1)} / ${(update.total / 1e6).toFixed(1)} MB`,
      );
    } else {
      progress.removeAttribute("value");
      message(
        update.phase === "metadata"
          ? "Finding the official Mojang download…"
          : "Verifying Mojang's download checksum…",
      );
    }
  }
  async function load(official: boolean, restoring = false) {
    if (task) return;
    if (!restoring) selectionRevision++;
    if (!official && !base) {
      message("Download official assets or select a local JAR first.", true);
      return;
    }
    const job = { controller: new AbortController(), committed: false };
    task = job;
    busy(true);
    let prepared: Prepared | undefined;
    const selectedPacks = [...packs],
      remember = el<HTMLInputElement>("remember-assets").checked;
    try {
      const candidate = official
        ? await (ctx.download ?? downloadOfficialAssets)({
            signal: job.controller.signal,
            progress: report,
          })
        : base!;
      job.controller.signal.throwIfAborted();
      message("Preparing models and textures…");
      progress.removeAttribute("value");
      prepared = await ctx.assets.prepare(candidate, selectedPacks);
      job.controller.signal.throwIfAborted();
      const candidateSource = official ? "official" : source;
      ctx.activate(
        prepared,
        candidateSource === "official"
          ? `Official Java ${ASSET_VERSION}`
          : candidate.name,
      );
      job.committed = true;
      base = candidate;
      source = candidateSource;
      names();
      cancel.hidden = true;
      if (!restoring) {
        try {
          if (remember)
            await ctx.storage.remember("assets", {
              base,
              packs: selectedPacks,
              source,
              version: ASSET_VERSION,
            } satisfies StoredAssets);
          else await ctx.storage.forget("assets");
        } catch {
          ctx.toast(
            remember
              ? "Assets loaded, but browser storage could not cache them. You can download or select them again next time."
              : "Assets loaded, but browser storage could not clear the previously saved assets.",
          );
        }
      }
      message("Game assets loaded. Your guide and files stay on this device.");
      if (!restoring && dialog.open) dialog.close();
    } catch (error) {
      if (prepared && !job.committed && ctx.assets.current !== prepared)
        ctx.assets.dispose(prepared);
      const canceled = job.controller.signal.aborted;
      message(
        canceled
          ? "Canceled. Current assets are unchanged."
          : `Could not load assets: ${error instanceof Error ? error.message : String(error)} You can retry or use a local JAR.`,
        !canceled,
      );
      if (restoring && !canceled)
        ctx.toast(
          "Saved game assets could not be loaded. Open Assets to download or choose them again.",
        );
    } finally {
      if (task === job) {
        task = null;
        busy(false);
      }
    }
  }
  function stop() {
    if (!task || task.committed) return;
    task.controller.abort();
    cancel.disabled = true;
    message("Canceling asset loading…");
  }
  function open() {
    if (!dialog.open) dialog.showModal();
  }
  el("assets-button").onclick = el("choose-assets").onclick = open;
  el("download-official-assets").onclick = () => void load(true);
  el("download-default-assets").onclick = () => {
    open();
    void load(true);
  };
  el("close-assets").onclick = () => {
    stop();
    dialog.close();
  };
  dialog.addEventListener("cancel", stop);
  dialog.addEventListener("close", stop);
  cancel.onclick = stop;
  el("base-file").onchange = () => {
    selectionRevision++;
    base = el<HTMLInputElement>("base-file").files?.[0];
    source = "local";
    names();
  };
  el("pack-files").onchange = () => {
    selectionRevision++;
    packs = [...(el<HTMLInputElement>("pack-files").files ?? [])];
    names();
  };
  el("assets-form").onsubmit = (event) => {
    event.preventDefault();
    void load(false);
  };
  el("forget-assets").onclick = () => {
    selectionRevision++;
    void ctx.storage
      .forget("assets")
      .then(() =>
        message(
          "Saved assets cleared. Current previews remain available until you close the app.",
        ),
      )
      .catch(() =>
        message(
          "Could not clear saved assets. Browser storage may be unavailable.",
          true,
        ),
      );
  };
  names();
  return {
    async restore() {
      const revision = selectionRevision;
      let saved: StoredAssets | undefined;
      try {
        saved = await ctx.storage.recall<StoredAssets>("assets");
      } catch {
        return;
      }
      if (!saved || revision !== selectionRevision) return;
      if (
        !(saved.base instanceof File) ||
        !Array.isArray(saved.packs) ||
        saved.packs.some((pack) => !(pack instanceof File)) ||
        (saved.source === "official" && saved.version !== ASSET_VERSION)
      ) {
        ctx.toast(
          "Saved game assets are unavailable for this version. Open Assets to download or choose them again.",
        );
        return;
      }
      if (task) return; // A user-started download takes priority over late cache reads.
      base = saved.base;
      packs = saved.packs;
      source = saved.source === "official" ? "official" : "local";
      names();
      await load(false, true);
    },
  };
}
