import "./styles.css";
import exampleSource from "../../.agents/skills/mcguide/assets/example.mcguide?raw";
import { layout } from "./layout";
import { setupAiDisclosure } from "./ai-disclosure";
import { setupApplicationMenus } from "./menus";
import { initializeCore } from "./core";
import { createAssets } from "./assets";
import { createEditor } from "./editor";
import { createViewport, createThumbnailRenderer } from "./viewport";
import {
  openGuide,
  saveGuide,
  remember,
  recall,
  forget,
  type GuideHandle,
} from "./storage";
import type { Guide, Snapshot, SliceRanges, Diagnostic } from "./types";

const element = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing UI element: ${id}`);
  return found as T;
};
element("app").innerHTML = layout;
setupApplicationMenus(element("application-menus"));
void setupAiDisclosure(element<HTMLAnchorElement>("ai-disclosure-link"));

interface Preferences {
  ranges: SliceRanges;
  axis: number;
  highlight: boolean;
  sourceHidden: boolean;
  logCollapsed: boolean;
  orthographic: boolean;
}

async function start() {
  const core = await initializeCore();
  const assets = createAssets();
  const viewport = createViewport(
    element("viewport"),
    (message) => {
      element("view-status").textContent = message;
    },
    () => {
      syncProjection();
      persistPreferences();
    },
  );
  const dialog = element<HTMLDialogElement>("assets-dialog");
  const saved = await recall<{
    source: string;
    lastValid: string;
    step: number;
    filename: string;
    savedSource: string;
  }>("draft").catch(() => undefined);
  const preferences = await recall<Preferences>("preferences").catch(
    () => undefined,
  );
  let source = saved?.source ?? exampleSource;
  let lastValid = saved?.lastValid ?? exampleSource;
  let savedSource = saved?.savedSource ?? source;
  let filename = saved?.filename ?? "example.mcguide";
  let handle: GuideHandle | undefined;
  let guide: Guide | null = null;
  let selected = saved?.step ?? 0;
  let snapshot: Snapshot | null = null;
  let ranges: SliceRanges = preferences?.ranges ?? [null, null, null];
  let axis = preferences?.axis ?? 1;
  let limits: [[number, number], [number, number], [number, number]] = [
    [0, 0],
    [0, 0],
    [0, 0],
  ];
  let baseFile: File | undefined;
  let packFiles: File[] = [];
  let validationTimer = 0;
  let toastTimer = 0;
  let preferencesTimer = 0;
  let thumbnailEpoch = 0;
  let thumbnailBusy = false;
  let thumbnailRenderer: ReturnType<typeof createThumbnailRenderer> | undefined;
  const thumbnailQueue: {
    index: number;
    image: HTMLImageElement;
    epoch: number;
  }[] = [];
  const thumbnailCache = new Map<number, string>();
  const thumbnailObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting || !assets.current) continue;
        const image = entry.target as HTMLImageElement;
        thumbnailObserver.unobserve(image);
        thumbnailQueue.push({
          index: Number(image.dataset.index),
          image,
          epoch: thumbnailEpoch,
        });
      }
      void drainThumbnails();
    },
    { root: element("steps"), rootMargin: "150px" },
  );

  function toast(message: string) {
    element("toast").textContent = message;
    element("toast").hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      element("toast").hidden = true;
    }, 5500);
  }
  function reportError(error: unknown) {
    toast(error instanceof Error ? error.message : String(error));
  }
  function updateFile() {
    element("filename").textContent = filename;
    element("dirty").hidden = source === savedSource;
    document.title = `${source !== savedSource ? "• " : ""}${filename} · MCGuide`;
  }
  function persistDraft() {
    void remember("draft", {
      source,
      lastValid,
      step: selected,
      filename,
      savedSource,
    }).catch(() => {
      /* Editing stays usable when browser storage is unavailable. */
    });
  }
  function persistPreferences() {
    window.clearTimeout(preferencesTimer);
    preferencesTimer = window.setTimeout(() => {
      const settings: Preferences = {
        ranges,
        axis,
        highlight: element<HTMLInputElement>("highlight").checked,
        sourceHidden: document
          .querySelector(".workspace")!
          .classList.contains("source-hidden"),
        logCollapsed: element("log-body").hidden,
        orthographic: viewport.orthographic,
      };
      void remember("preferences", settings).catch(() => undefined);
    }, 200);
  }
  function showDiagnostics(items: Diagnostic[], valid: boolean) {
    editor.diagnostics(items);
    const errors = items.filter((item) => item.severity === "error").length;
    const warnings = items.length - errors;
    element("validation-status").textContent = valid
      ? warnings
        ? `Valid · ${warnings} warning${warnings === 1 ? "" : "s"}`
        : "Guide is valid"
      : `${errors} error${errors === 1 ? "" : "s"} · preview unchanged`;
    element("validation-status").classList.toggle("invalid", !valid);
    element("diagnostics").replaceChildren();
    for (const item of items) {
      const button = document.createElement("button");
      button.className = `diagnostic ${item.severity}`;
      button.textContent = `Line ${item.span.line}: ${item.message}`;
      button.onclick = () => editor.reveal(item.span.line);
      element("diagnostics").append(button);
    }
    if (!items.length)
      element("diagnostics").textContent =
        "All steps validated against Java 26.3. Ctrl+Space for suggestions.";
    element("stale").hidden = valid;
  }
  function updateLimits() {
    limits = [
      [Infinity, -Infinity],
      [Infinity, -Infinity],
      [Infinity, -Infinity],
    ];
    for (const step of guide?.steps ?? [])
      for (const block of step.added)
        for (let a = 0; a < 3; a++) {
          limits[a][0] = Math.min(limits[a][0], block.pos[a]);
          limits[a][1] = Math.max(limits[a][1], block.pos[a]);
        }
    for (let a = 0; a < 3; a++)
      if (!Number.isFinite(limits[a][0])) limits[a] = [0, 0];
    updateSliceInputs();
  }
  function renderSteps() {
    if (!guide) return;
    thumbnailEpoch++;
    thumbnailCache.clear();
    thumbnailQueue.length = 0;
    thumbnailObserver.disconnect();
    const list = element("steps");
    list.replaceChildren();
    guide.steps.forEach((step, index) => {
      const card = document.createElement("button");
      card.className = `step-card${selected === index ? " active" : ""}`;
      card.dataset.index = String(index);
      card.setAttribute("aria-label", `Step ${index + 1}: ${step.title}`);
      card.setAttribute("aria-current", selected === index ? "step" : "false");
      const thumbnail = document.createElement("div");
      thumbnail.className = "thumbnail";
      const number = document.createElement("span");
      number.className = "step-number";
      number.textContent = String(index + 1).padStart(2, "0");
      const image = document.createElement("img");
      image.dataset.index = String(index);
      image.alt = `Preview of step ${index + 1}`;
      image.hidden = true;
      const label = document.createElement("span");
      label.className = "preview-label";
      label.textContent = assets.current
        ? "Preparing preview…"
        : "Load assets to preview";
      thumbnail.append(image, label, number);
      thumbnailObserver.observe(image);
      // Observe the visible container: hidden images have no intersection area.
      image.hidden = false;
      image.style.visibility = "hidden";
      image.style.position = "absolute";
      const content = document.createElement("div");
      content.className = "card-content";
      const title = document.createElement("span");
      title.className = "card-title";
      assets.text(title, step.title_tokens);
      const stats = document.createElement("span");
      stats.className = "card-stats";
      const add = document.createElement("span");
      add.className = "addition";
      add.textContent = `+${step.added.length}`;
      const remove = document.createElement("span");
      remove.className = "removal";
      remove.textContent = `−${step.removed.length}`;
      stats.append(add, remove);
      if (!step.added.length && !step.removed.length) {
        const note = document.createElement("span");
        note.textContent = "Instruction";
        stats.append(note);
      }
      content.append(title, stats);
      card.append(thumbnail, content);
      card.onclick = () => select(index, true);
      list.append(card);
    });
    assets.text(element("guide-title"), guide.title_tokens);
    element("game-version").textContent = guide.minecraft;
    element("step-count").textContent = `${guide.steps.length} steps`;
    const count = guide.steps.reduce(
      (sum, step) => sum + step.added.length + step.removed.length,
      0,
    );
    element("guide-total").textContent = `${count.toLocaleString()} changes`;
  }
  async function drainThumbnails() {
    if (thumbnailBusy) return;
    thumbnailBusy = true;
    try {
      while (thumbnailQueue.length && assets.current) {
        const job = thumbnailQueue.shift()!;
        const canceled = () =>
          job.epoch !== thumbnailEpoch || !job.image.isConnected;
        if (canceled()) continue;
        await new Promise((resolve) => window.setTimeout(resolve, 30));
        if (canceled()) continue;
        let url = thumbnailCache.get(job.index);
        if (!url) {
          thumbnailRenderer ??= createThumbnailRenderer();
          url =
            (await thumbnailRenderer(
              assets.current,
              core.preview(job.index),
              canceled,
            )) ?? undefined;
          if (url && !canceled()) {
            if (thumbnailCache.size >= 80)
              thumbnailCache.delete(thumbnailCache.keys().next().value!);
            thumbnailCache.set(job.index, url);
          }
        }
        if (url && !canceled()) {
          job.image.src = url;
          job.image.style.visibility = "visible";
          const label =
            job.image.parentElement?.querySelector(".preview-label");
          if (label) label.remove();
        }
      }
    } catch (error) {
      toast(`A thumbnail could not be rendered: ${String(error)}`);
    } finally {
      thumbnailBusy = false;
    }
  }
  function renderLog() {
    if (!guide || !snapshot) return;
    const step = guide.steps[selected];
    assets.text(element("log-title"), step.title_tokens);
    assets.text(element("log-description"), step.description_tokens);
    const changes = element("change-list");
    changes.replaceChildren();
    for (const group of snapshot.changes) {
      const details = document.createElement("details");
      details.className = "change-group";
      const summary = document.createElement("summary");
      summary.className = "change-summary";
      const sign = document.createElement("span");
      sign.className = `change-operation ${group.operation === "add" ? "addition" : "removal"}`;
      sign.textContent = group.operation === "add" ? "+" : "−";
      const entry =
        core.catalog.find(
          (entry) => entry.id === group.state.id && entry.kind === "item",
        ) ??
        core.catalog.find(
          (entry) => entry.id === group.state.id && entry.kind === "block",
        );
      const name = document.createElement("span");
      name.textContent =
        entry?.label ?? group.state.id.replace("minecraft:", "");
      name.title = `${group.state.id} ${JSON.stringify(group.state.properties)}`;
      const count = document.createElement("span");
      count.className = "change-count";
      count.textContent = `${group.positions.length}×`;
      summary.append(
        sign,
        assets.image({ id: group.state.id, kind: entry?.kind ?? "block" }),
        name,
        count,
      );
      const coordinates = document.createElement("pre");
      coordinates.className = "change-coordinates";
      details.ontoggle = () => {
        if (details.open && !coordinates.textContent)
          coordinates.textContent = group.positions
            .map((position) => position.join(", "))
            .join("\n");
      };
      details.append(summary, coordinates);
      changes.append(details);
    }
    if (!snapshot.changes.length) {
      const p = document.createElement("p");
      p.className = "no-changes";
      p.textContent = "Instruction only · build unchanged";
      changes.append(p);
    }
  }
  function refreshView(frame = false) {
    persistPreferences();
    if (assets.current && snapshot)
      void viewport.show(
        assets.current,
        snapshot,
        ranges,
        element<HTMLInputElement>("highlight").checked,
        frame,
      );
  }
  function select(index: number, reveal = false, frame = false) {
    if (!guide) return;
    selected = Math.max(0, Math.min(index, guide.steps.length - 1));
    snapshot = core.select(selected);
    element<HTMLButtonElement>("previous").disabled = selected === 0;
    element<HTMLButtonElement>("next").disabled =
      selected === guide.steps.length - 1;
    element("current-step").textContent =
      `Step ${selected + 1} of ${guide.steps.length}`;
    element("progress-fill").style.strokeDashoffset = String(
      100 - (100 * (selected + 1)) / guide.steps.length,
    );
    for (const card of document.querySelectorAll<HTMLButtonElement>(
      ".step-card",
    )) {
      const active = Number(card.dataset.index) === selected;
      card.classList.toggle("active", active);
      card.setAttribute("aria-current", active ? "step" : "false");
    }
    if (reveal) editor.reveal(guide.steps[selected].start_line);
    renderLog();
    refreshView(frame);
    persistDraft();
  }
  function validate(frame = false) {
    const result = core.compile(source);
    if (result.guide) {
      guide = result.guide;
      lastValid = source;
      selected = Math.min(selected, guide.steps.length - 1);
      updateLimits();
      renderSteps();
      select(selected, false, frame);
    }
    showDiagnostics(result.diagnostics, result.guide !== null);
    persistDraft();
  }
  const editor = createEditor(
    element("editor"),
    source,
    core,
    assets,
    (text) => {
      if (editor.muted) return;
      source = text;
      updateFile();
      window.clearTimeout(validationTimer);
      element("validation-status").textContent = "Checking source…";
      validationTimer = window.setTimeout(() => validate(), 300);
    },
  );

  function updateSliceInputs() {
    const range = ranges[axis] ?? limits[axis];
    element<HTMLInputElement>("slice-enabled").checked = ranges[axis] !== null;
    for (const [id, value] of [
      ["slice-min", range[0]],
      ["slice-max", range[1]],
      ["slice-min-range", range[0]],
      ["slice-max-range", range[1]],
    ] as const) {
      const input = element<HTMLInputElement>(id);
      input.min = String(limits[axis][0]);
      input.max = String(limits[axis][1]);
      input.value = String(value);
      input.disabled = ranges[axis] === null;
    }
    for (const button of document.querySelectorAll<HTMLButtonElement>(
      "[data-axis]",
    )) {
      const selected = Number(button.dataset.axis) === axis;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    }
    const enabled = ranges.flatMap((range, a) =>
      range ? [`${"XYZ"[a]} ${range[0]}…${range[1]}`] : [],
    );
    element("slice-summary").textContent = enabled.length
      ? enabled.join(" · ")
      : "All blocks visible";
  }
  function setRange(id: string, side: 0 | 1) {
    const value = Number(element<HTMLInputElement>(id).value);
    if (!Number.isInteger(value)) return;
    const range: [number, number] = [...(ranges[axis] ?? limits[axis])];
    range[side] = Math.max(limits[axis][0], Math.min(limits[axis][1], value));
    if (range[0] > range[1]) range[1 - side] = range[side];
    ranges[axis] = range;
    updateSliceInputs();
    refreshView();
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>(
    "[data-axis]",
  ))
    button.onclick = () => {
      axis = Number(button.dataset.axis);
      updateSliceInputs();
    };
  element("slice-enabled").onchange = () => {
    ranges[axis] = element<HTMLInputElement>("slice-enabled").checked
      ? [...limits[axis]]
      : null;
    updateSliceInputs();
    refreshView();
  };
  for (const [id, side] of [
    ["slice-min", 0],
    ["slice-max", 1],
    ["slice-min-range", 0],
    ["slice-max-range", 1],
  ] as const)
    element(id).oninput = () => setRange(id, side);
  element("slice-reset").onclick = () => {
    ranges = [null, null, null];
    updateSliceInputs();
    refreshView();
  };
  element("slice-button").onclick = () => {
    const panel = element("slice-panel");
    panel.hidden = !panel.hidden;
    setPanelOpen("slice-button", !panel.hidden);
  };
  element("highlight").onchange = () => refreshView();
  element("frame").onclick = () => viewport.frame();
  function syncProjection() {
    for (const button of document.querySelectorAll<HTMLButtonElement>(
      "[data-projection]",
    )) {
      const selected =
        (button.dataset.projection === "orthographic") ===
        viewport.orthographic;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    }
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>(
    "[data-projection]",
  ))
    button.onclick = () =>
      viewport.switchProjection(button.dataset.projection === "orthographic");
  function setPanelOpen(id: string, open: boolean) {
    element(id).setAttribute("aria-checked", String(open));
  }
  function toggleSource() {
    const hidden = document
      .querySelector(".workspace")!
      .classList.toggle("source-hidden");
    setPanelOpen("code-button", !hidden);
    if (hidden && element("source-panel").contains(document.activeElement))
      element("view-menu-trigger").focus();
    persistPreferences();
  }
  element("code-button").onclick = toggleSource;
  element("close-source").onclick = () => {
    toggleSource();
    element("view-menu-trigger").focus();
  };
  element("previous").onclick = () => select(selected - 1, true);
  element("next").onclick = () => select(selected + 1, true);
  element("fold-all").onclick = () => editor.fold();
  element("unfold-all").onclick = () => editor.unfold();
  function toggleInstructions() {
    const body = element("log-body");
    body.hidden = !body.hidden;
    element("build-log").classList.toggle("collapsed", body.hidden);
    element("log-toggle").textContent = body.hidden ? "Expand" : "Collapse";
    element("log-toggle").setAttribute("aria-expanded", String(!body.hidden));
    setPanelOpen("instructions-button", !body.hidden);
    persistPreferences();
  }
  element("log-toggle").onclick = toggleInstructions;
  element("instructions-button").onclick = toggleInstructions;

  const unsaved = () => source !== savedSource;
  element("open").onclick = () => {
    if (
      unsaved() &&
      !window.confirm("Replace this guide and discard unsaved source changes?")
    )
      return;
    void (async () => {
      const opened = await openGuide();
      if (!opened) return;
      source = await opened.file.text();
      savedSource = source;
      handle = opened.handle;
      filename = opened.file.name;
      selected = 0;
      ranges = [null, null, null];
      editor.replace(source);
      updateFile();
      validate(true);
    })().catch(reportError);
  };
  async function save(saveAs = false) {
    const result = await saveGuide(source, filename, handle, saveAs);
    if (!result) return;
    handle = result.handle;
    if (handle) filename = handle.name;
    savedSource = source;
    updateFile();
    persistDraft();
    toast(
      result.downloaded
        ? "Downloaded a .mcguide copy. The original file was not changed."
        : `Saved ${filename}`,
    );
  }
  element("save").onclick = () => {
    void save().catch(reportError);
  };
  element("save-as").onclick = () => {
    void save(true).catch(reportError);
  };
  window.addEventListener("beforeunload", (event) => {
    if (unsaved()) event.preventDefault();
  });
  window.addEventListener("keydown", (event) => {
    if (document.querySelector("dialog[open]")) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      void save(event.shiftKey).catch(reportError);
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "o") {
      event.preventDefault();
      element("open").click();
      return;
    }
    if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      const pane = {
        "1": "slice-button",
        "2": "instructions-button",
        "3": "code-button",
      }[event.key];
      if (pane) {
        event.preventDefault();
        if (!event.repeat) element(pane).click();
        return;
      }
    }
    if (
      (event.target as HTMLElement).closest(
        '.cm-editor, input, textarea, select, dialog, .app-menu, [contenteditable]:not([contenteditable="false"])',
      )
    )
      return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key.toLowerCase() === "h" && !event.repeat) {
      event.preventDefault();
      const highlight = element<HTMLInputElement>("highlight");
      highlight.checked = !highlight.checked;
      refreshView();
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      select(selected + 1, true);
    }
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      select(selected - 1, true);
    }
  });

  function openAssets() {
    dialog.showModal();
  }
  element("assets-button").onclick = openAssets;
  element("choose-assets").onclick = openAssets;
  element("close-assets").onclick = () => dialog.close();
  function assetNames() {
    element("base-name").textContent =
      baseFile?.name ??
      "Choose the 26.3 client JAR from your Minecraft versions folder.";
    element("pack-names").textContent = packFiles.length
      ? packFiles.map((file) => file.name).join(" · ")
      : "No overrides selected. First selected pack has highest priority.";
  }
  element("base-file").onchange = () => {
    baseFile = element<HTMLInputElement>("base-file").files?.[0];
    assetNames();
  };
  element("pack-files").onchange = () => {
    packFiles = [...(element<HTMLInputElement>("pack-files").files ?? [])];
    assetNames();
  };
  async function loadAssets() {
    if (!baseFile) {
      element("asset-status").textContent =
        "Choose a Java 26.3 client JAR first.";
      return;
    }
    const button = element<HTMLButtonElement>("apply-assets");
    button.disabled = true;
    element("asset-status").textContent =
      "Preparing local models and textures…";
    try {
      const prepared = await assets.prepare(baseFile, packFiles);
      thumbnailEpoch++;
      thumbnailQueue.length = 0;
      viewport.clear();
      const previous = assets.activate(prepared);
      if (previous) assets.dispose(previous);
      element("empty-assets").hidden = true;
      element("asset-menu-status").textContent = `Loaded: ${baseFile.name}`;
      renderSteps();
      renderLog();
      refreshView(true);
      if (element<HTMLInputElement>("remember-assets").checked) {
        try {
          await remember("assets", { base: baseFile, packs: packFiles });
        } catch {
          toast(
            "Assets loaded. Browser storage could not remember them; choose them again next time.",
          );
        }
      } else await forget("assets").catch(() => undefined);
      element("asset-status").textContent = `${baseFile.name} loaded locally.`;
      dialog.close();
    } catch (error) {
      element("asset-status").textContent =
        `Could not load assets: ${String(error)}`;
    } finally {
      button.disabled = false;
    }
  }
  element("assets-form").onsubmit = (event) => {
    event.preventDefault();
    void loadAssets();
  };
  element("forget-assets").onclick = () => {
    void forget("assets")
      .then(() => {
        element("asset-status").textContent =
          "Remembered assets cleared. Current previews remain available until you close the app.";
      })
      .catch(reportError);
  };

  const sourceHidden = preferences?.sourceHidden ?? window.innerWidth < 1000;
  document
    .querySelector(".workspace")!
    .classList.toggle("source-hidden", sourceHidden);
  setPanelOpen("code-button", !sourceHidden);
  element<HTMLInputElement>("highlight").checked =
    preferences?.highlight ?? true;
  if (preferences?.logCollapsed) element("log-toggle").click();
  if (preferences?.orthographic) viewport.switchProjection(true);
  syncProjection();

  // Recover the last valid world before validating an unfinished saved draft.
  if (source !== lastValid) {
    const recovered = core.compile(lastValid);
    if (recovered.guide) {
      guide = recovered.guide;
      updateLimits();
      renderSteps();
      select(selected);
    }
  }
  validate(true);
  updateFile();
  const storedAssets = await recall<{ base: File; packs: File[] }>(
    "assets",
  ).catch(() => undefined);
  if (storedAssets?.base) {
    baseFile = storedAssets.base;
    packFiles = storedAssets.packs;
    assetNames();
    void loadAssets();
  }
}

void start().catch((error) => {
  element("validation-status").textContent = "Application could not start";
  element("diagnostics").textContent = String(error);
  element("guide-title").textContent = "Startup error";
  console.error(error);
});
