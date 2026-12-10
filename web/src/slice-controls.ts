import {
  fitRanges,
  moveBoundary,
  newInspection,
  sliceView,
  type Axis,
  type Endpoint,
  type Inspection,
  type SliceLimits,
} from "./slice-state";

export type InspectionChange = "ranges" | "opacity" | "tool";

/** DOM controls for one inspection state. Rendering and guide semantics stay
 * outside this module; every input edits the same state and notifies once. */
export function createSliceControls(
  initial: Inspection,
  changed: (state: Inspection, kind: InspectionChange) => void,
) {
  const el = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById(id) as T;
  let state = initial;
  let limits: SliceLimits = [
    [0, 0],
    [0, 0],
    [0, 0],
  ];
  let ready = false;
  let stepLimits = limits;
  const panel = el("slice-panel");
  const bar = el("slice-options");
  const view = () => sliceView(state.ranges, limits, stepLimits);
  const values = (axis: Axis) => view().ranges[axis];
  const notify = (kind: InspectionChange) => {
    sync();
    changed(state, kind);
  };
  function clearManual(axis: Axis) {
    for (const side of [0, 1] as const) {
      const input = el<HTMLInputElement>(`slice-${axis}-${side}-input`);
      input.removeAttribute("aria-invalid");
      input.value = String(values(axis)[side]);
    }
    el(`slice-${axis}-error`).textContent = "";
  }

  function sync() {
    const displayed = view();
    const active = state.tool === "slices";
    const closing =
      panel.contains(document.activeElement) &&
      (!active || !state.propertiesOpen);
    panel.hidden = !active || !state.propertiesOpen;
    bar.hidden = !active;
    el("viewport-wrap").classList.toggle("slices-active", active);
    el("slice-button").setAttribute("aria-checked", String(active));
    el("tool-slices").setAttribute("aria-pressed", String(active));
    el("tool-navigation").setAttribute("aria-pressed", String(!active));
    el("slice-properties").setAttribute("aria-expanded", String(!panel.hidden));
    el("slice-properties").setAttribute("aria-pressed", String(!panel.hidden));
    if (closing)
      el(active ? "slice-properties" : "tool-navigation").focus({
        preventScroll: true,
      });
    for (const axis of [0, 1, 2] as const) {
      const range = values(axis);
      const row = panel.querySelector<HTMLElement>(
        `[data-slice-axis="${axis}"]`,
      )!;
      const interval = displayed.limits[axis];
      const span = interval[1] - interval[0];
      row.style.setProperty(
        "--range-start",
        `${span ? ((range[0] - interval[0]) / span) * 100 : 0}%`,
      );
      row.style.setProperty(
        "--range-end",
        `${span ? ((range[1] - interval[0]) / span) * 100 : 100}%`,
      );
      for (const side of [0, 1] as const)
        for (const kind of ["input", "range"] as const) {
          const input = el<HTMLInputElement>(`slice-${axis}-${side}-${kind}`);
          input.min = String(interval[0]);
          input.max = String(interval[1]);
          input.disabled = !ready || (kind === "range" && span === 0);
          // Don't replace a partial manual entry during an unrelated redraw.
          if (
            kind === "range" ||
            (document.activeElement !== input &&
              !input.hasAttribute("aria-invalid"))
          )
            input.value = String(range[side]);
          if (kind === "range") {
            input.setAttribute("aria-valuetext", String(range[side]));
            // At a collapsed extreme, the only thumb that can expand the range
            // must receive pointer hits, even if its opposite has keyboard focus.
            const expandsFromEdge =
              (side === 0 && range[0] === interval[1]) ||
              (side === 1 && range[1] === interval[0]);
            input.style.zIndex = expandsFromEdge
              ? "4"
              : document.activeElement === input
                ? "3"
                : String(side + 1);
          }
        }
    }
    for (const id of ["slice-opacity", "slice-opacity-properties"]) {
      el<HTMLInputElement>(id).value = String(state.outsideOpacity);
      el(`${id}-value`).textContent = `${state.outsideOpacity}%`;
    }
    const cuts = state.ranges.flatMap((range, axis) =>
      range
        ? [
            `${"XYZ"[axis]} ${displayed.ranges[axis][0]}…${displayed.ranges[axis][1]}`,
          ]
        : [],
    );
    el("slice-summary").textContent = cuts.length
      ? cuts.join(" · ")
      : "All layers visible";
    el<HTMLButtonElement>("slice-reset").disabled = !cuts.length;
    el("tool-navigation").title = cuts.length
      ? "Navigation · Slice remains applied"
      : "Navigation";
  }
  function boundary(axis: Axis, side: Endpoint, value: number) {
    state = {
      ...state,
      ranges: moveBoundary(state.ranges, limits, axis, side, value, stepLimits),
    };
    clearManual(axis);
    notify("ranges");
  }
  function tool(tool: Inspection["tool"]) {
    state = { ...state, tool };
    if (tool === "slices" && !state.slicesVisited)
      state = { ...state, slicesVisited: true, propertiesOpen: true };
    notify("tool");
  }
  el("tool-navigation").onclick = () => tool("navigation");
  el("tool-slices").onclick = () =>
    tool(state.tool === "slices" ? "navigation" : "slices");
  el("slice-button").onclick = () =>
    tool(state.tool === "slices" ? "navigation" : "slices");
  el("slice-properties").onclick = () => {
    state = { ...state, propertiesOpen: !state.propertiesOpen };
    notify("tool");
  };
  el("slice-properties-close").onclick = () => {
    state = { ...state, propertiesOpen: false };
    notify("tool");
  };
  el("slice-reset").onclick = () => {
    state = { ...state, ranges: [null, null, null] };
    for (const axis of [0, 1, 2] as const) clearManual(axis);
    notify("ranges");
  };
  for (const id of ["slice-opacity", "slice-opacity-properties"])
    el<HTMLInputElement>(id).oninput = (event) => {
      state = {
        ...state,
        outsideOpacity: Number((event.target as HTMLInputElement).value),
      };
      notify("opacity");
    };
  for (const axis of [0, 1, 2] as const)
    for (const side of [0, 1] as const) {
      const slider = el<HTMLInputElement>(`slice-${axis}-${side}-range`);
      slider.oninput = () => boundary(axis, side, Number(slider.value));
      slider.onfocus = slider.onblur = sync;
      const input = el<HTMLInputElement>(`slice-${axis}-${side}-input`);
      const error = el(`slice-${axis}-error`);
      const commit = () => {
        if (!ready) return;
        if (
          !/^-?\d+$/.test(input.value.trim()) ||
          !Number.isSafeInteger(Number(input.value))
        ) {
          error.textContent = "Enter a whole block coordinate.";
          input.setAttribute("aria-invalid", "true");
          return;
        }
        boundary(axis, side, Number(input.value));
        input.value = String(values(axis)[side]);
      };
      input.onblur = commit;
      input.onkeydown = (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          commit();
        }
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          input.value = String(values(axis)[side]);
          input.removeAttribute("aria-invalid");
          error.textContent = panel.querySelector(
            `[data-slice-axis="${axis}"] [aria-invalid="true"]`,
          )
            ? "Enter a whole block coordinate."
            : "";
        }
      };
    }
  sync();
  return {
    get state() {
      return state;
    },
    boundary,
    restoreRanges(ranges: Inspection["ranges"]) {
      state = { ...state, ranges: fitRanges(ranges, limits) };
      notify("ranges");
    },
    setLimits(next: SliceLimits, available = true) {
      limits = next;
      stepLimits = next;
      ready = available;
      state = { ...state, ranges: fitRanges(state.ranges, limits) };
      sync();
      return state;
    },
    setStepLimits(next: SliceLimits) {
      stepLimits = next;
      sync();
    },
    resetGuide() {
      state = newInspection();
      for (const axis of [0, 1, 2] as const) clearManual(axis);
      sync();
      return state;
    },
  };
}
