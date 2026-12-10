import "./styles.css";
import exampleSource from "../../.agents/skills/mcguide/assets/example.mcguide?raw";
import { layout } from "./layout";
import { setupAiDisclosure } from "./ai-disclosure";
import { setupApplicationMenus } from "./menus";
import { setupPaneResizing, type PaneSizes } from "./pane-resizing";
import { createSliceControls } from "./slice-controls";
import {
  recoverInspection,
  saveInspection,
  stepSliceLimits,
  type Inspection,
  type SliceLimits,
} from "./slice-state";
import {
  unitLabel,
  stepGroups,
  groupAt,
  stepLabel,
  type StepGroup,
} from "./guide-presentation";
import { initializeCore, type CoreJob, type ReaderSnapshot } from "./core";
import { filenameSuggestion } from "./filenames";
import { openDraft } from "./draft-storage";
import { createReaderUI, type ReaderUI } from "./reader-ui";
import { createGuideTransfers, type ImportIdentity } from "./guide-transfers";
import { formatMajor } from "./sharing";
import { createAssets } from "./assets";
import { setupAssetControls } from "./asset-controls";
import { createEditor } from "./editor";
import { createViewport, createThumbnailRenderer } from "./viewport";
import {
  saveGuide,
  remember,
  recall,
  forget,
  type GuideHandle,
} from "./storage";
import type {
  Guide,
  SliceRanges,
  Diagnostic,
  ReaderChoices,
  PreparedGuide,
  Compilation,
} from "./types";

const element = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing UI element: ${id}`);
  return found as T;
};
element("app").innerHTML = layout;
setupApplicationMenus(element("application-menus"));
const disclosureReady = setupAiDisclosure(
  element<HTMLAnchorElement>("ai-disclosure-link"),
);

interface Preferences {
  highlight: boolean;
  sourceHidden: boolean;
  logCollapsed: boolean;
  orthographic: boolean;
  originOn: boolean;
  placeholdersOpen: boolean;
  placeholdersCollapsed: boolean;
  paneSizes: PaneSizes;
  stepNumbers: boolean;
  combineSteps: boolean;
}

interface Draft {
  source: string;
  lastValid: string;
  step: number;
  filename: string;
  savedSource: string;
  choices?: ReaderChoices;
  workspaceId?: string;
  inspection?: Inspection;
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
  const drafts = await openDraft<Draft>({ recall, remember });
  const saved = await drafts.read().catch(() => undefined);
  const preferences = await recall<Preferences>("preferences").catch(
    () => undefined,
  );
  const panes = setupPaneResizing(preferences?.paneSizes, persistPreferences);
  let source = (saved?.source ?? exampleSource).replace(/\r\n/g, "\n");
  let lastValid = (saved?.lastValid ?? exampleSource).replace(/\r\n/g, "\n");
  let savedSource = saved?.savedSource ?? source;
  let filename = saved?.filename ?? "example.mcguide";
  let handle: GuideHandle | undefined;
  let guide: Guide | null = null;
  let selected = saved?.step ?? 0;
  let navigationTarget = selected;
  let snapshot: ReaderSnapshot | null = null;
  let choices: ReaderChoices = saved?.choices ?? {};
  let combineSteps = preferences?.combineSteps ?? true;
  let presentedSteps: StepGroup[] = [];
  let approvedBudget = 100000,
    sourceRevision = 0,
    validationRevision = 0,
    selectionEpoch = 0;
  let validationPending = true;
  let validationJob: CoreJob | undefined;
  let reader: ReaderUI | undefined;
  let transfers: ReturnType<typeof createGuideTransfers> | undefined;
  let workspaceId = saved?.workspaceId ?? crypto.randomUUID();
  let inspection = recoverInspection(workspaceId, saved?.inspection);
  let ranges = inspection.ranges;
  let limits: SliceLimits = [
    [0, 0],
    [0, 0],
    [0, 0],
  ];
  let stepLimits = stepSliceLimits(null);
  let validationTimer = 0;
  let toastTimer = 0;
  let draftWarningShown = false;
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
        if (
          !entry.isIntersecting ||
          (!assets.current && !guide?.placeholders.length)
        )
          continue;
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
    if (error instanceof DOMException && error.name === "AbortError") return;
    toast(error instanceof Error ? error.message : String(error));
  }
  function updateFile() {
    element("filename").textContent = filename;
    element("dirty").hidden = source === savedSource;
    document.title = `${source !== savedSource ? "• " : ""}${filename} · MCGuide`;
  }
  function persistDraft(): Promise<void> {
    return drafts
      .write({
        source,
        lastValid,
        step: navigationTarget,
        filename,
        savedSource,
        choices,
        workspaceId,
        inspection,
      })
      .catch(() => {
        if (draftWarningShown) return;
        draftWarningShown = true;
        toast(
          "Draft recovery is unavailable in this tab. Save your guide before reloading.",
        );
      });
  }
  function persistPreferences() {
    window.clearTimeout(preferencesTimer);
    preferencesTimer = window.setTimeout(() => {
      const settings: Preferences = {
        highlight: element<HTMLInputElement>("highlight").checked,
        sourceHidden: document
          .querySelector(".workspace")!
          .classList.contains("source-hidden"),
        logCollapsed: element("log-body").hidden,
        orthographic: viewport.orthographic,
        originOn: reader?.originOn ?? preferences?.originOn ?? false,
        placeholdersOpen:
          reader?.placeholdersOpen ?? preferences?.placeholdersOpen ?? false,
        placeholdersCollapsed:
          reader?.placeholdersCollapsed ??
          preferences?.placeholdersCollapsed ??
          false,
        paneSizes: panes.sizes(),
        combineSteps,
        stepNumbers:
          element("step-numbers").getAttribute("aria-checked") !== "false",
      };
      void remember("preferences", settings).catch(() => undefined);
    }, 200);
  }
  function showDiagnostics(items: Diagnostic[], valid: boolean) {
    const warning = filenameSuggestion(source, filename).warning;
    if (warning)
      items = [
        ...items,
        {
          severity: "warning",
          code: "filename-suggestion",
          message: warning,
          span: { line: 1, column: 1, length: 1 },
          step: null,
          position: null,
        },
      ];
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
    element("stale").textContent =
      "Source has errors. Showing the last valid guide.";
    element("raise-current").hidden = !items.some(
      (d) => d.code === "operation-budget",
    );
    try {
      element("format-version").textContent = `MCGUIDE ${formatMajor(source)}`;
    } catch {
      element("format-version").textContent = "MCGUIDE ?";
    }
    reader?.refresh();
    if (!guide) {
      element("guide-title").textContent = "No validated guide";
      element("current-step").textContent = "No validated steps";
      element<HTMLButtonElement>("previous").disabled =
        element<HTMLButtonElement>("next").disabled = true;
    }
  }
  const sliceControls = createSliceControls(inspection, (next, kind) => {
    inspection = next;
    ranges = next.ranges;
    viewport.inspection(next, limits, guide !== null, stepLimits);
    // Small synchronous tab-local recovery avoids rewriting a large guide for
    // every pointer movement. The draft carries a fallback with its identity.
    if (!saveInspection(workspaceId, inspection)) void persistDraft();
    if (kind !== "tool") refreshView();
  });
  viewport.onBoundary(sliceControls.boundary, sliceControls.restoreRanges);
  function resetInspection() {
    workspaceId = crypto.randomUUID();
    inspection = sliceControls.resetGuide();
    ranges = inspection.ranges;
    saveInspection(workspaceId, inspection);
  }
  function updateLimits() {
    limits = [
      [Infinity, -Infinity],
      [Infinity, -Infinity],
      [Infinity, -Infinity],
    ];
    for (const step of guide?.steps ?? [])
      for (const block of [...step.added, ...step.markers_added])
        for (let a = 0; a < 3; a++) {
          limits[a][0] = Math.min(limits[a][0], block.pos[a]);
          limits[a][1] = Math.max(limits[a][1], block.pos[a]);
        }
    for (let a = 0; a < 3; a++)
      if (!Number.isFinite(limits[a][0])) limits[a] = [0, 0];
    inspection = sliceControls.setLimits(limits, guide !== null);
    sliceControls.setStepLimits(stepLimits);
    ranges = inspection.ranges;
    viewport.inspection(inspection, limits, guide !== null, stepLimits);
    saveInspection(workspaceId, inspection);
  }
  function changeUnits(
    blocks: number,
    markers: { quantity: number; kind: "item" | "mob" }[],
  ) {
    const totals = { block: blocks, item: 0, mob: 0 };
    for (const marker of markers) totals[marker.kind] += marker.quantity;
    return (["block", "item", "mob"] as const)
      .filter(
        (kind) =>
          totals[kind] ||
          (!Object.values(totals).some(Boolean) && kind === "block"),
      )
      .map(
        (kind) =>
          `${totals[kind].toLocaleString()} ${unitLabel(kind, totals[kind])}`,
      )
      .join(" · ");
  }
  function renderSteps() {
    thumbnailEpoch++;
    thumbnailCache.clear();
    thumbnailQueue.length = 0;
    thumbnailObserver.disconnect();
    const list = element("steps");
    list.replaceChildren();
    presentedSteps = stepGroups(guide?.steps ?? [], combineSteps);
    if (!guide) {
      element("game-version").textContent = "";
      element("step-count").textContent = "0 steps";
      element("guide-total").textContent = "";
      element("progress-fill").style.strokeDashoffset = "100";
      return;
    }
    presentedSteps.forEach((group) => {
      const index = group.change,
        step = guide!.steps[index];
      const card = document.createElement("button");
      card.className = `step-card${selected === index ? " active" : ""}`;
      card.dataset.index = String(index);
      card.setAttribute("aria-label", `Step ${index + 1}: ${step.title}`);
      card.setAttribute("aria-current", selected === index ? "step" : "false");
      const thumbnail = document.createElement("div");
      thumbnail.className = "thumbnail";
      const number = document.createElement("span");
      number.className = "step-number";
      number.textContent = stepLabel(group);
      const image = document.createElement("img");
      image.dataset.index = String(index);
      image.alt = `Preview of ${stepLabel(group).toLowerCase()}`;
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
      add.textContent = `+${changeUnits(step.added.length, step.markers_added)}`;
      const remove = document.createElement("span");
      remove.className = "removal";
      remove.textContent = `−${changeUnits(step.removed.length, step.markers_removed)}`;
      stats.append(add, remove);
      if (
        !step.added.length &&
        !step.removed.length &&
        !step.markers_added.length &&
        !step.markers_removed.length
      ) {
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
    const items = guide.steps.flatMap((step) => [
      ...step.markers_added,
      ...step.markers_removed,
    ]);
    element("guide-total").textContent = `${changeUnits(count, items)} changed`;
  }
  async function drainThumbnails() {
    if (thumbnailBusy) return;
    thumbnailBusy = true;
    try {
      while (
        thumbnailQueue.length &&
        (assets.current || guide?.placeholders.length)
      ) {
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
              await core.preview(job.index, choices),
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
      reportError(error);
    } finally {
      thumbnailBusy = false;
      if (
        thumbnailQueue.length &&
        (assets.current || guide?.placeholders.length)
      )
        void drainThumbnails();
    }
  }
  function renderLog() {
    if (!guide || !snapshot) return;
    const group = groupAt(presentedSteps, selected);
    if (!group) return;
    const step = guide.steps[group.change];
    assets.text(element("log-title"), step.title_tokens);
    function exclusionLabel(index: number, includeStep = false) {
      const label = document.createElement("span");
      label.className = "materials-excluded";
      label.textContent = `${includeStep ? `Step ${index + 1} · ` : ""}Materials excluded`;
      label.title =
        "Additions use already-available blocks. Removed blocks remain reusable.";
      return label;
    }
    if (step.exclude_materials)
      element("log-title").append(exclusionLabel(group.change, true));
    const description = element("log-description");
    description.replaceChildren();
    for (let index = group.start; index <= group.end; index++) {
      const part = guide.steps[index];
      if (
        index !== group.change &&
        (part.description_tokens.length ||
          part.title !== `Step ${index + 1}` ||
          part.exclude_materials)
      ) {
        const heading = document.createElement("h3");
        heading.className = "step-instruction-title";
        heading.append(
          document.createTextNode(
            `Step ${index + 1}${part.title === `Step ${index + 1}` ? "" : " · "}`,
          ),
        );
        if (part.title !== `Step ${index + 1}`) {
          const label = document.createElement("span");
          assets.text(label, part.title_tokens);
          heading.append(label);
        }
        if (part.exclude_materials) heading.append(exclusionLabel(index));
        description.append(heading);
      }
      if (part.description_tokens.length) {
        const text = document.createElement("p");
        assets.text(text, part.description_tokens);
        description.append(text);
      }
    }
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
          (entry) => entry.id === group.id && entry.kind === group.kind,
        ) ??
        core.catalog.find(
          (entry) => entry.id === group.id && entry.kind === "block",
        );
      const name = document.createElement("span");
      name.textContent = entry?.label ?? group.id.replace("minecraft:", "");
      name.title = group.id;
      const count = document.createElement("span");
      count.className = "change-count";
      count.textContent = `×${group.count.toLocaleString()} ${unitLabel(group.kind, group.count)}`;
      summary.append(sign);
      if (group.id.startsWith("placeholder:")) {
        assets.text(name, [
          {
            type: "reference",
            id: group.id,
            label: group.id,
            kind: "placeholder",
            known: true,
          },
        ]);
        summary.append(name, count);
      } else
        summary.append(
          name,
          assets.image({ id: group.id, kind: group.kind }),
          count,
        );
      const coordinates = document.createElement("pre");
      coordinates.className = "change-coordinates";
      details.ontoggle = () => {
        if (details.open && !coordinates.textContent)
          coordinates.textContent =
            group.kind !== "block"
              ? group.markers
                  .map(
                    (item) =>
                      `${item.pos.join(", ")} ×${item.quantity.toLocaleString()}`,
                  )
                  .join("\n")
              : group.variants
                  .map((variant) => {
                    const properties = Object.entries(variant.state.properties)
                      .map(([key, value]) => `${key}=${value}`)
                      .join(", ");
                    return `${properties || "Default state"}${variant.automatic_connections ? " · automatic connections" : ""}\n${variant.positions.map((position) => position.join(", ")).join("\n")}`;
                  })
                  .join("\n\n");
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
    reader?.refresh();
    if (snapshot)
      void viewport.show(
        assets.current,
        snapshot,
        ranges,
        element<HTMLInputElement>("highlight").checked,
        frame,
        inspection.outsideOpacity,
      );
  }
  async function select(
    index: number,
    reveal = false,
    frame = false,
    ready?: ReaderSnapshot,
  ): Promise<void> {
    if (!guide) return;
    const epoch = ++selectionEpoch,
      currentGuide = guide;
    const underlying = Math.max(0, Math.min(index, guide.steps.length - 1));
    const group = groupAt(presentedSteps, underlying);
    if (!group) return;
    const target = group.change;
    navigationTarget = underlying;
    const requestedChoices = choices;
    let next: ReaderSnapshot;
    try {
      next =
        ready?.step === target && ready.choices === requestedChoices
          ? ready
          : await core.select(target, requestedChoices);
    } catch (error) {
      reportError(error);
      return;
    }
    if (epoch !== selectionEpoch || currentGuide !== guide) return;
    // A mapping may change while this worker job is running. Preserve the latest
    // navigation intent, but never display geometry resolved with older choices.
    if (requestedChoices !== choices) return select(underlying, reveal, frame);
    if (selected !== target) reader?.clearReference();
    selected = target;
    snapshot = next;
    stepLimits = stepSliceLimits(next.bounds);
    sliceControls.setStepLimits(stepLimits);
    viewport.inspection(inspection, limits, true, stepLimits);
    const groupIndex = presentedSteps.findIndex(
      (entry) => entry.change === target,
    );
    element<HTMLButtonElement>("previous").disabled = groupIndex === 0;
    element<HTMLButtonElement>("next").disabled =
      groupIndex === presentedSteps.length - 1;
    element("current-step").textContent =
      `${stepLabel(group)} of ${guide.steps.length}`;
    element("progress-fill").style.strokeDashoffset = String(
      100 - (100 * (group.end + 1)) / guide.steps.length,
    );
    for (const card of document.querySelectorAll<HTMLButtonElement>(
      ".step-card",
    )) {
      const active = Number(card.dataset.index) === selected;
      card.classList.toggle("active", active);
      card.setAttribute("aria-current", active ? "step" : "false");
    }
    if (reveal && source === lastValid && !validationPending)
      editor.reveal(guide.steps[group.start].start_line);
    renderLog();
    refreshView(frame);
    persistDraft();
  }
  function navigateStep(direction: number) {
    const group = groupAt(presentedSteps, navigationTarget);
    if (!group) return;
    const index = Math.max(
      0,
      Math.min(
        presentedSteps.indexOf(group) + direction,
        presentedSteps.length - 1,
      ),
    );
    void select(presentedSteps[index].change, true);
  }
  async function validate(frame = false, migrate = false) {
    const ticket = ++validationRevision,
      input = source;
    validationJob?.cancel();
    const job = core.prepare(input, approvedBudget, migrate);
    validationJob = job;
    validationPending = true;
    reader?.refresh();
    try {
      const prepared = await job.result,
        result = prepared.compilation;
      if (ticket !== validationRevision || input !== source) {
        job.cancel();
        return;
      }
      if (result.guide && prepared.source !== null) {
        const index = Math.min(navigationTarget, result.guide.steps.length - 1),
          ready = await job.select(index, choices);
        if (ticket !== validationRevision || input !== source) {
          job.cancel();
          return;
        }
        job.activate();
        guide = result.guide;
        editor.refreshReferences();
        if (prepared.source !== source) {
          source = prepared.source;
          sourceRevision++;
          editor.replace(source);
          syncEditorHistory();
          updateFile();
        }
        lastValid = source;
        validationPending = false;
        updateLimits();
        renderSteps();
        await select(index, false, frame, ready);
        if (ticket !== validationRevision) return;
        if (prepared.notices.length) toast(prepared.notices.join(" "));
      } else {
        job.cancel();
        validationPending = false;
        if (/^\s*mcguide 1\s*$/m.test(source))
          result.diagnostics.push({
            severity: "warning",
            code: "migration-needed",
            message:
              "This older guide needs migration after validation errors are fixed. Use File → Migrate to format 2.",
            span: { line: 1, column: 1, length: 1 },
            step: null,
            position: null,
          });
      }
      showDiagnostics(result.diagnostics, result.guide !== null);
      persistDraft();
      if (
        migrate &&
        result.requested_budget &&
        result.diagnostics.some((d) => d.code === "operation-budget")
      )
        void disclosureReady.then(() => {
          if (input === source) transfers?.raiseCurrent();
        });
    } catch (error) {
      job.cancel();
      if (ticket === validationRevision) {
        validationPending = false;
        reportError(error);
      }
    }
  }
  const editor = createEditor(
    element("editor"),
    source,
    core,
    assets,
    (text) => {
      if (editor.muted) return;
      source = text;
      sourceRevision++;
      validationRevision++;
      validationJob?.cancel();
      validationPending = true;
      element("stale").hidden = false;
      element("stale").textContent =
        "Checking changed source. Showing the last valid guide.";
      reader?.clearReference();
      reader?.refresh();
      updateFile();
      window.clearTimeout(validationTimer);
      element("validation-status").textContent = "Checking source…";
      validationTimer = window.setTimeout(() => void validate(), 300);
      syncEditorHistory();
    },
  );

  function syncEditorHistory() {
    const availability = editor.history();
    element<HTMLButtonElement>("editor-undo").disabled = !availability.undo;
    element<HTMLButtonElement>("editor-redo").disabled = !availability.redo;
  }
  function revealEditor() {
    if (
      document.querySelector(".workspace")!.classList.contains("source-hidden")
    )
      toggleSource();
  }
  for (const [id, command] of [
    ["editor-undo", "undo"],
    ["editor-redo", "redo"],
    ["editor-find", "find"],
    ["editor-line", "line"],
    ["editor-comment", "comment"],
    ["fold-all", "fold"],
    ["unfold-all", "unfold"],
  ] as const) {
    element(id).onclick = () => {
      revealEditor();
      editor.command(command);
      syncEditorHistory();
    };
  }
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  if (mac) {
    for (const id of [
      "editor-undo",
      "editor-redo",
      "editor-find",
      "editor-line",
      "editor-comment",
    ]) {
      const kbd = element(id).querySelector("kbd");
      if (kbd) kbd.textContent = kbd.textContent!.replace("Ctrl", "Cmd");
    }
  } else if (!/Linux/.test(navigator.platform))
    element("editor-redo").querySelector("kbd")!.textContent = "Ctrl Y";
  let stepNumbers = preferences?.stepNumbers ?? true;
  editor.stepNumbers(stepNumbers);
  element("step-numbers").setAttribute("aria-checked", String(stepNumbers));
  element("step-numbers").onclick = () => {
    stepNumbers = !stepNumbers;
    editor.stepNumbers(stepNumbers);
    element("step-numbers").setAttribute("aria-checked", String(stepNumbers));
    persistPreferences();
  };
  element("editor-menu-trigger").addEventListener(
    "pointerdown",
    syncEditorHistory,
  );
  syncEditorHistory();

  element("highlight").onchange = () => refreshView();
  element("frame").onclick = () => viewport.frame();
  function syncProjection() {
    const button = element("projection-toggle");
    button.setAttribute("aria-checked", String(viewport.orthographic));
    button.title = viewport.orthographic
      ? "Orthographic · Switch to perspective"
      : "Perspective · Switch to orthographic";
  }
  element("projection-toggle").onclick = () =>
    viewport.switchProjection(!viewport.orthographic);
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
  element("previous").onclick = () => navigateStep(-1);
  element("next").onclick = () => navigateStep(1);
  element("combine-steps").setAttribute("aria-checked", String(combineSteps));
  element("combine-steps").onclick = () => {
    combineSteps = !combineSteps;
    reader?.clearReference();
    element("combine-steps").setAttribute("aria-checked", String(combineSteps));
    renderSteps();
    if (guide) void select(navigationTarget);
    persistPreferences();
  };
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
  async function save(saveAs = false) {
    const writtenSource = source,
      revision = sourceRevision;
    const suggestion = filenameSuggestion(source, filename);
    if (suggestion.warning) toast(suggestion.warning);
    const result = await saveGuide(
      writtenSource,
      suggestion.filename,
      handle,
      saveAs,
    );
    if (!result) return;
    // Saving a snapshot must not mark later edits or a newly opened guide saved.
    if (revision !== sourceRevision) {
      toast(
        "Saved the earlier source snapshot. Current changes remain unsaved.",
      );
      return;
    }
    handle = result.handle;
    filename = handle?.name ?? suggestion.filename;
    savedSource = writtenSource;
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
    if (document.querySelector("dialog:modal")) return;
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
        "4": "placeholders-toggle",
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
    if (event.key.toLowerCase() === "o" && !event.repeat) {
      event.preventDefault();
      element("origin-toggle").click();
    }
    if (event.key === "Escape") reader?.clearReference();
    if (event.key.toLowerCase() === "h" && !event.repeat) {
      event.preventDefault();
      const highlight = element<HTMLInputElement>("highlight");
      highlight.checked = !highlight.checked;
      refreshView();
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      navigateStep(1);
    }
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      navigateStep(-1);
    }
  });

  const assetControls = setupAssetControls({
    assets,
    storage: { recall, remember, forget },
    toast,
    activate(prepared, label) {
      thumbnailEpoch++;
      thumbnailQueue.length = 0;
      viewport.clear();
      const previous = assets.activate(prepared);
      if (previous) assets.dispose(previous);
      element("empty-assets").hidden = true;
      element("asset-menu-status").textContent = `Loaded: ${label}`;
      renderSteps();
      renderLog();
      refreshView(true);
    },
  });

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

  let invalidChoices = 0;
  if (typeof choices !== "object" || !choices || Array.isArray(choices)) {
    choices = {};
    invalidChoices++;
  }
  for (const [id, choice] of Object.entries(choices)) {
    try {
      if (!/^placeholder:[a-z0-9_./-]+$/.test(id))
        throw new Error("Invalid saved ID");
      if (choice?.kind === "block")
        choices[id] = { kind: "block", state: core.normalize(choice.state) };
      else if (choice?.kind !== "none" && choice?.kind !== "unassigned")
        throw new Error("Invalid saved choice");
    } catch {
      delete choices[id];
      invalidChoices++;
    }
  }
  reader = createReaderUI({
    core,
    assets,
    viewport,
    state: () => ({
      source,
      lastValid,
      guide,
      snapshot,
      choices,
      pending: validationPending,
      ranges,
    }),
    setChoices(next) {
      choices = next;
      editor.refreshReferences();
      renderSteps();
      renderLog();
      reader?.refresh();
      void select(navigationTarget);
      persistDraft();
    },
    persistPreferences,
    toast,
    originInitially: preferences?.originOn ?? false,
    placeholdersInitially: preferences?.placeholdersOpen ?? false,
    placeholdersCollapsedInitially: preferences?.placeholdersCollapsed ?? false,
  });
  if (invalidChoices)
    toast(
      `${invalidChoices} invalid saved placeholder choices reset to unassigned.`,
    );
  async function acceptPrepared(
    job: CoreJob,
    result: PreparedGuide,
    budget: number,
    identity: ImportIdentity,
  ) {
    if (!result.compilation.guide || result.source === null)
      throw new Error("Candidate is not validated.");
    window.clearTimeout(validationTimer);
    validationRevision++;
    validationJob?.cancel();
    const revision = sourceRevision,
      nextGuide = result.compilation.guide;
    const target =
      identity.kind === "current"
        ? Math.min(navigationTarget, nextGuide.steps.length - 1)
        : 0;
    const nextChoices = identity.kind === "current" ? choices : {};
    const ready = await job.select(target, nextChoices);
    if (revision !== sourceRevision)
      throw new Error("Source changed while opening; review and retry.");
    job.activate();
    source = result.source;
    sourceRevision++;
    guide = nextGuide;
    lastValid = source;
    validationPending = false;
    approvedBudget = budget;
    if (identity.kind !== "current") {
      savedSource = identity.kind === "local" ? (identity.baseline ?? "") : "";
      handle = identity.handle;
      filename = identity.filename ?? filenameSuggestion(source).filename;
      choices = nextChoices;
      resetInspection();
    }
    reader?.clearReference();
    editor.replace(source);
    editor.refreshReferences();
    syncEditorHistory();
    updateFile();
    updateLimits();
    renderSteps();
    await select(target, false, identity.kind !== "current", ready);
    showDiagnostics(result.compilation.diagnostics, true);
    persistDraft();
  }
  function openInvalid(
    input: string,
    compilation: Compilation,
    identity: ImportIdentity,
    budget: number,
  ) {
    window.clearTimeout(validationTimer);
    validationRevision++;
    validationJob?.cancel();
    core.clear();
    source = input.replace(/\r\n/g, "\n");
    sourceRevision++;
    savedSource = identity.baseline ?? input;
    handle = identity.handle;
    filename = identity.filename ?? filenameSuggestion(source).filename;
    choices = {};
    resetInspection();
    guide = null;
    snapshot = null;
    lastValid = "";
    selected = 0;
    navigationTarget = 0;
    selectionEpoch++;
    approvedBudget = budget;
    validationPending = false;
    reader?.clearReference();
    editor.replace(source);
    viewport.clear();
    updateLimits();
    renderSteps();
    element("change-list").replaceChildren();
    element("log-description").textContent = "";
    element("log-title").textContent =
      "Fix source diagnostics to preview this guide.";
    if (compilation.version === 1 || /^\s*mcguide 1\s*$/m.test(source))
      compilation.diagnostics.push({
        severity: "warning",
        code: "migration-needed",
        message:
          "Older format needs migration after errors are corrected. Use File → Migrate to format 2.",
        span: { line: 1, column: 1, length: 1 },
        step: null,
        position: null,
      });
    showDiagnostics(compilation.diagnostics, false);
    updateFile();
    persistDraft();
    revealEditor();
    if (input !== source)
      toast(
        "Normalized line endings to LF; the original file was not written.",
      );
  }
  transfers = createGuideTransfers({
    core,
    disclosureReady,
    state: () => ({ source, savedSource, filename, budget: approvedBudget }),
    accept: acceptPrepared,
    openInvalid,
    approveCurrentBudget(value) {
      approvedBudget = value;
    },
    toast,
  });
  element("raise-current").onclick = () => transfers?.raiseCurrent();

  // Recover the last valid world before validating an unfinished saved draft.
  if (source !== lastValid) {
    const recovery = core.prepare(lastValid, approvedBudget, true),
      recovered = await recovery.result;
    if (recovered.compilation.guide) {
      const target = Math.min(
          navigationTarget,
          recovered.compilation.guide.steps.length - 1,
        ),
        ready = await recovery.select(target, choices);
      recovery.activate();
      guide = recovered.compilation.guide;
      updateLimits();
      renderSteps();
      await select(target, false, false, ready);
    } else recovery.cancel();
  }
  await validate(true, true);
  updateFile();
  if (saved?.source.includes("\r\n"))
    toast(
      "Recovered source normalized to LF; save explicitly to keep the change.",
    );
  void transfers.handleHash();
  void assetControls.restore();
}

void start().catch((error) => {
  element("validation-status").textContent = "Application could not start";
  element("diagnostics").textContent = String(error);
  element("guide-title").textContent = "Startup error";
  console.error(error);
});
