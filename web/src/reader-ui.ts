import { unitLabel } from "./guide-presentation";
import type { Core } from "./core";
import type { Assets } from "./assets";
import type { createViewport } from "./viewport";
import type {
  Guide,
  ReaderChoices,
  ReaderChoice,
  ResourceSummary,
  SliceRanges,
  Snapshot,
  TextToken,
  BlockState,
} from "./types";
import { isPlaceholder, placeholderLabel } from "./substitutions";
import { copyText } from "./sharing";

const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
type Coordinate = Extract<TextToken, { type: "coordinate" }>;
type Reference = Extract<TextToken, { type: "reference" }>;
export interface ReaderState {
  guide: Guide | null;
  snapshot: Snapshot | null;
  choices: ReaderChoices;
  source: string;
  lastValid: string;
  pending: boolean;
  ranges: SliceRanges;
}
interface Context {
  core: Core;
  assets: Assets;
  viewport: ReturnType<typeof createViewport>;
  state(): ReaderState;
  setChoices(choices: ReaderChoices): void;
  persistPreferences(): void;
  toast(message: string): void;
  originInitially: boolean;
  placeholdersInitially: boolean;
  placeholdersCollapsedInitially: boolean;
}

/** Reader-only state. It never mutates authored blocks or source text. */
export function createReaderUI(ctx: Context) {
  let originOn = ctx.originInitially,
    placeholdersOpen = ctx.placeholdersInitially,
    placeholdersCollapsed = ctx.placeholdersCollapsedInitially;
  let active: Coordinate | null = null;
  const coordinateNodes = new Map<
    Coordinate,
    { button: HTMLButtonElement; frame: HTMLButtonElement }
  >();
  let pickerID = "",
    pickerLimit = 50;
  let report: ResourceSummary | null = null,
    reportGuide: Guide | null = null,
    reportKey = "",
    resourcesRevision = 0;
  const knownBlock = (id: string) =>
    ctx.core.catalog.find((e) => e.id === id && e.kind === "block");
  function material(token: Reference): Reference & { none?: boolean } {
    if (
      !isPlaceholder(token.id) ||
      !ctx.state().guide?.placeholders.includes(token.id)
    )
      return token;
    const name = placeholderLabel(token.id),
      choice = ctx.state().choices[token.id];
    if (choice?.kind === "none")
      return {
        ...token,
        label: `${name} → None`,
        kind: "placeholder",
        known: true,
        none: true,
      };
    if (choice?.kind === "block")
      return {
        ...token,
        id: choice.state.id,
        label: `${name} → ${knownBlock(choice.state.id)?.label ?? choice.state.id}`,
        kind: "block",
        known: true,
      };
    return {
      ...token,
      label: `${name} → Unassigned`,
      kind: "placeholder",
      known: true,
    };
  }
  function syncCoordinateNodes() {
    const state = ctx.state(),
      valid = state.source === state.lastValid && !state.pending;
    for (const [token, nodes] of coordinateNodes) {
      if (!nodes.button.isConnected) {
        coordinateNodes.delete(token);
        continue;
      }
      nodes.button.disabled = !valid;
      nodes.frame.disabled = !valid;
      nodes.button.setAttribute("aria-pressed", String(active === token));
      nodes.frame.hidden = active !== token;
    }
  }
  function spatial() {
    const state = ctx.state();
    ctx.viewport.origin(originOn, state.ranges);
    const blocks = state.snapshot?.blocks ?? [];
    el("empty-assets").hidden = Boolean(
      ctx.assets.current ||
      originOn ||
      active ||
      blocks.some((b) => isPlaceholder(b.state.id)),
    );
    const outside = ctx.viewport.reference(
      active,
      [...blocks, ...(state.snapshot?.markers ?? [])],
      state.ranges,
    );
    el("reference-status").hidden = !active || !outside;
    el("reference-status").textContent = outside
      ? "Outside current slices"
      : "";
    syncCoordinateNodes();
  }
  ctx.assets.configureText({
    material,
    coordinate(token) {
      const group = document.createElement("span");
      group.className = "coordinate-reference-group";
      const button = document.createElement("button");
      button.className = "coordinate-reference";
      button.type = "button";
      const label = document.createElement("span");
      label.className = "coordinate-label";
      label.textContent = token.label;
      button.append(label);
      const icon = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "svg",
      );
      icon.setAttribute("viewBox", "0 0 16 16");
      icon.setAttribute("aria-hidden", "true");
      icon.innerHTML =
        '<circle cx="8" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 1v3m0 8v3M1 8h3m8 0h3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
      button.append(icon);
      button.setAttribute("aria-label", `Highlight ${token.label}`);
      button.setAttribute("aria-pressed", String(active === token));
      const frame = document.createElement("button");
      frame.type = "button";
      frame.className = "reference-frame text-button";
      frame.textContent = "Frame";
      frame.title = "Frame reference";
      frame.setAttribute("aria-label", `Frame reference ${token.label}`);
      frame.hidden = active !== token;
      const state = ctx.state();
      button.disabled = frame.disabled =
        state.source !== state.lastValid || state.pending;
      button.onclick = () => {
        active = active === token ? null : token;
        spatial();
      };
      frame.onclick = () => ctx.viewport.frameRegion(token);
      coordinateNodes.set(token, { button, frame });
      group.append(button, frame);
      return group;
    },
  });
  function setOrigin(value: boolean) {
    originOn = value;
    el("origin-toggle").setAttribute("aria-checked", String(value));
    spatial();
    ctx.persistPreferences();
  }
  function togglePlaceholders() {
    placeholdersOpen = !placeholdersOpen;
    syncPane();
    ctx.persistPreferences();
  }
  function syncPane() {
    el("placeholders-panel").hidden = !placeholdersOpen;
    el("placeholders-panel").classList.toggle(
      "collapsed",
      placeholdersCollapsed,
    );
    el("placeholder-content").hidden = placeholdersCollapsed;
    el("placeholder-collapse").textContent = placeholdersCollapsed
      ? "Expand"
      : "Collapse";
    el("placeholder-collapse").setAttribute(
      "aria-expanded",
      String(!placeholdersCollapsed),
    );
    el("placeholders-toggle").setAttribute(
      "aria-checked",
      String(placeholdersOpen),
    );
    const workspace = document.querySelector(".workspace")!;
    workspace.classList.toggle("placeholders-open", placeholdersOpen);
    workspace.classList.toggle("placeholders-collapsed", placeholdersCollapsed);
  }
  el("origin-toggle").onclick = () => setOrigin(!originOn);
  el("find-origin").onclick = () => {
    setOrigin(true);
    el("empty-assets").hidden = true;
    ctx.viewport.frameRegion({ min: [0, 0, 0], max: [0, 0, 0] });
  };
  el("placeholders-toggle").onclick = togglePlaceholders;
  el("placeholder-collapse").onclick = () => {
    placeholdersCollapsed = !placeholdersCollapsed;
    syncPane();
    ctx.persistPreferences();
  };
  function updateChoice(id: string, choice: ReaderChoice) {
    if (choice.kind === "block")
      choice = { kind: "block", state: ctx.core.normalize(choice.state) };
    ctx.setChoices({ ...ctx.state().choices, [id]: choice });
  }
  el("placeholder-reset").onclick = () => ctx.setChoices({});
  function referenceToken(id: string): Reference {
    return {
      type: "reference",
      id,
      label: placeholderLabel(id),
      kind: "placeholder",
      known: true,
    };
  }
  function renderPlaceholders() {
    const state = ctx.state(),
      list = el("placeholder-list"),
      query = el<HTMLInputElement>("placeholder-search").value.toLowerCase();
    const expanded = new Set(
      [...list.querySelectorAll<HTMLElement>(".placeholder-row")]
        .filter((row) => row.querySelector("details")?.open)
        .map((row) => row.dataset.id),
    );
    const focused = document.activeElement as HTMLElement | null;
    const focusedID =
      focused?.closest<HTMLElement>(".placeholder-row")?.dataset.id;
    const focusedProperty = focused?.dataset.property;
    const focusedAction =
      focused?.tagName === "BUTTON" ? focused.textContent : null;
    list.replaceChildren();
    el("placeholder-status").textContent = !state.guide
      ? "No validated guide yet."
      : state.pending || state.source !== state.lastValid
        ? "Showing choices for the last valid preview."
        : "Choices apply across every step and stay on this device.";
    el<HTMLButtonElement>("placeholder-reset").disabled = !Object.values(
      state.choices,
    ).some((choice) => choice.kind !== "unassigned");
    for (const id of state.guide?.placeholders ?? []) {
      if (!`${id} ${placeholderLabel(id)}`.toLowerCase().includes(query))
        continue;
      const row = document.createElement("section");
      row.className = "placeholder-row";
      row.dataset.id = id;
      const label = document.createElement("strong");
      ctx.assets.text(label, [referenceToken(id)]);
      const code = document.createElement("code");
      code.textContent = id;
      const actions = document.createElement("div");
      actions.className = "placeholder-actions";
      for (const [text, action] of [
        [
          "Choose block",
          () => {
            pickerID = id;
            pickerLimit = 50;
            el<HTMLInputElement>("block-search").value = "";
            renderPicker();
            el<HTMLDialogElement>("block-picker").showModal();
            el("block-search").focus();
          },
        ],
        ["None", () => updateChoice(id, { kind: "none" })],
        ["Reset", () => updateChoice(id, { kind: "unassigned" })],
      ] as const) {
        const button = document.createElement("button");
        button.textContent = text;
        button.className = text === "Reset" ? "text-button" : "compact";
        if (text === "Reset")
          button.disabled =
            !state.choices[id] || state.choices[id].kind === "unassigned";
        if (text === "Choose block") {
          button.setAttribute("aria-haspopup", "dialog");
          button.setAttribute("aria-controls", "block-picker");
          button.classList.toggle(
            "selected",
            state.choices[id]?.kind === "block",
          );
        }
        if (text === "None") {
          const selected = state.choices[id]?.kind === "none";
          button.classList.toggle("selected", selected);
          button.setAttribute("aria-pressed", String(selected));
        }
        button.onclick = action;
        actions.append(button);
      }
      row.append(label, code, actions);
      const choice = state.choices[id];
      if (choice?.kind === "block") {
        const properties = ctx.core.properties(choice.state.id);
        if (Object.keys(properties).length) {
          const details = document.createElement("details");
          details.className = "placeholder-properties";
          details.open = expanded.has(id);
          const summary = document.createElement("summary");
          summary.textContent = "Properties";
          details.append(summary);
          for (const [key, values] of Object.entries(properties)) {
            const label = document.createElement("label");
            label.append(document.createTextNode(key));
            const select = document.createElement("select");
            select.className = "form-control";
            select.dataset.property = key;
            for (const value of values) {
              const option = new Option(value, value);
              option.selected = value === choice.state.properties[key];
              select.add(option);
            }
            select.onchange = () => {
              const state: BlockState = {
                id: choice.state.id,
                properties: { ...choice.state.properties, [key]: select.value },
              };
              try {
                updateChoice(id, { kind: "block", state });
              } catch (error) {
                ctx.toast(String(error));
              }
            };
            label.append(select);
            details.append(label);
          }
          row.append(details);
        }
      }
      list.append(row);
      if (id === focusedID) {
        const target = focusedProperty
          ? [...row.querySelectorAll<HTMLSelectElement>("select")].find(
              (s) => s.dataset.property === focusedProperty,
            )
          : [...row.querySelectorAll("button")].find(
              (b) => b.textContent === focusedAction,
            );
        target?.focus({ preventScroll: true });
      }
    }
    if (!list.childElementCount) {
      const p = document.createElement("p");
      p.className = "panel-note";
      p.textContent = state.guide?.placeholders.length
        ? "No matching IDs."
        : "This guide has no placeholders.";
      list.append(p);
    }
  }
  function renderPicker() {
    const query = el<HTMLInputElement>("block-search").value.toLowerCase(),
      list = el("block-results");
    list.replaceChildren();
    const blocks = ctx.core.catalog.filter(
      (e) =>
        e.kind === "block" &&
        !["minecraft:air", "minecraft:cave_air", "minecraft:void_air"].includes(
          e.id,
        ) &&
        `${e.id} ${e.label}`.toLowerCase().includes(query),
    );
    for (const entry of blocks.slice(0, pickerLimit)) {
      const button = document.createElement("button");
      button.append(
        document.createTextNode(entry.label),
        ctx.assets.image(entry),
      );
      button.title = entry.id;
      const choice = ctx.state().choices[pickerID];
      const selected = choice?.kind === "block" && choice.state.id === entry.id;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
      button.onclick = () => {
        try {
          updateChoice(pickerID, {
            kind: "block",
            state: { id: entry.id, properties: {} },
          });
          el<HTMLDialogElement>("block-picker").close();
        } catch (error) {
          ctx.toast(String(error));
        }
      };
      list.append(button);
    }
    if (!blocks.length) {
      const empty = document.createElement("p");
      empty.className = "panel-note";
      empty.textContent = "No matching blocks.";
      list.append(empty);
    }
    el("blocks-more").hidden = blocks.length <= pickerLimit;
  }
  el("placeholder-search").oninput = renderPlaceholders;
  el("block-search").oninput = () => {
    pickerLimit = 50;
    renderPicker();
  };
  el("blocks-more").onclick = () => {
    pickerLimit += 50;
    renderPicker();
  };
  el("block-picker-close").onclick = () =>
    el<HTMLDialogElement>("block-picker").close();
  el<HTMLDialogElement>("block-picker").onclose = () => {
    for (const row of el("placeholder-list").querySelectorAll<HTMLElement>(
      ".placeholder-row",
    ))
      if (row.dataset.id === pickerID) row.querySelector("button")?.focus();
  };

  function orderedRows() {
    const rows = [...(report?.rows ?? [])];
    return rows.sort(
      (a, b) =>
        (el<HTMLSelectElement>("resources-sort").value === "quantity"
          ? b.quantity - a.quantity
          : 0) ||
        a.label.localeCompare(b.label) ||
        a.id.localeCompare(b.id) ||
        a.kind.localeCompare(b.kind),
    );
  }
  function displayResources() {
    const state = ctx.state(),
      list = el("resource-list"),
      query = el<HTMLInputElement>("resources-search").value.toLowerCase(),
      temporary = el<HTMLInputElement>("resources-temporary").checked;
    list.replaceChildren();
    const supplies = el("resource-supplies");
    supplies.replaceChildren();
    supplies.hidden = true;
    el<HTMLButtonElement>("resource-copy").disabled = !state.guide || !report;
    if (!state.guide) {
      el("resources-status").textContent = "No validated guide yet.";
      return;
    }
    if (!report) {
      el("resources-status").textContent = "Calculating requirements…";
      return;
    }
    const stale = state.pending || state.source !== state.lastValid;
    el("resources-status").textContent = [
      temporary
        ? "Whole guide · additional block cells, item units, and mobs. Assumes removed blocks, items, and mobs are reused."
        : "Final build · additional block cells, item units, and mobs after supplied stock is credited.",
      state.guide.steps.some((step) => step.exclude_materials)
        ? "Materials-excluded steps use already-available blocks, items, and mobs; repeated additions reuse stock."
        : "",
      report.incomplete ? "Incomplete: some choices are unassigned." : "",
      stale ? "Showing the last valid guide." : "",
    ]
      .filter(Boolean)
      .join(" ");
    for (const supply of report.unassigned_supplies) {
      const note = document.createElement("p");
      note.textContent = `Unassigned supply: ${supply.label} (${supply.id}) — choose a block in Placeholders to check reuse.`;
      supplies.append(note);
    }
    supplies.hidden = !report.unassigned_supplies.length;
    for (const item of orderedRows().filter((r) =>
      `${r.label} ${r.id} ${r.kind}`.toLowerCase().includes(query),
    )) {
      const row = document.createElement("div");
      row.className = "resource-row";
      const name = document.createElement("span");
      name.textContent = item.unassigned
        ? `${item.label} → Unassigned`
        : item.label;
      name.title = item.id;
      const count = document.createElement("span");
      count.className = "quantity";
      count.textContent = `×${item.quantity.toLocaleString()} ${unitLabel(item.kind, item.quantity)}`;
      row.append(
        name,
        ctx.assets.image({
          id: item.id,
          kind: item.unassigned ? "placeholder" : item.kind,
        }),
        count,
      );
      list.append(row);
    }
    if (!list.childElementCount)
      list.textContent = report.rows.length
        ? "No matching resources."
        : report.incomplete
          ? "No additional requirements currently counted. Resolve unassigned supplies to check the totals."
          : "No additional requirements for this mode.";
  }
  async function renderResources() {
    if (!el<HTMLDialogElement>("resources-dialog").open) return;
    const state = ctx.state(),
      key =
        JSON.stringify(state.choices) +
        el<HTMLInputElement>("resources-temporary").checked;
    if (reportGuide === state.guide && reportKey === key) {
      displayResources();
      return;
    }
    const revision = ++resourcesRevision;
    el("resource-copy-text").hidden = true;
    el("resource-copy-status").textContent = "";
    report = null;
    displayResources();
    if (!state.guide) return;
    try {
      const result = await ctx.core.resources(
        state.choices,
        el<HTMLInputElement>("resources-temporary").checked,
      );
      if (revision !== resourcesRevision || ctx.state().guide !== state.guide)
        return;
      report = result;
      reportGuide = state.guide;
      reportKey = key;
      displayResources();
    } catch (error) {
      if (
        revision === resourcesRevision &&
        !(error instanceof DOMException && error.name === "AbortError")
      )
        el("resources-status").textContent = String(error);
    }
  }
  const openResources = () => {
    el<HTMLDialogElement>("resources-dialog").showModal();
    void renderResources();
  };
  el("resources-button").onclick = el("resources-header").onclick =
    openResources;
  el("resources-close").onclick = () =>
    el<HTMLDialogElement>("resources-dialog").close();
  el("resources-temporary").onchange = () => void renderResources();
  el("resources-search").oninput = el("resources-sort").onchange =
    displayResources;
  el("resource-copy").onclick = () => {
    if (!report) return;
    const text = [
      el("resources-status").textContent,
      ...orderedRows().map(
        (r) =>
          `${r.quantity} ${unitLabel(r.kind, r.quantity)} ${r.id} — ${r.label}${r.unassigned ? " (unassigned)" : ""}`,
      ),
      ...report.unassigned_supplies.map(
        (supply) =>
          `Unassigned supply: ${supply.label} (${supply.id}) — choose a block to check reuse.`,
      ),
    ].join("\n");
    void copyText(text)
      .then(
        () =>
          (el("resource-copy-status").textContent = "Copied complete list."),
      )
      .catch(() => {
        const area = el<HTMLTextAreaElement>("resource-copy-text");
        area.hidden = false;
        area.value = text;
        area.focus();
        area.select();
        el("resource-copy-status").textContent =
          "Select and copy the complete list.";
      });
  };
  syncPane();
  setOrigin(originOn);
  return {
    material,
    refresh() {
      spatial();
      renderPlaceholders();
      void renderResources();
    },
    clearReference() {
      for (const nodes of coordinateNodes.values())
        if (document.activeElement === nodes.frame) nodes.button.focus();
      active = null;
      spatial();
    },
    get originOn() {
      return originOn;
    },
    get placeholdersOpen() {
      return placeholdersOpen;
    },
    get placeholdersCollapsed() {
      return placeholdersCollapsed;
    },
  };
}
export type ReaderUI = ReturnType<typeof createReaderUI>;
