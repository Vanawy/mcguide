export interface PaneSizes {
  stepsWidth?: number;
  stepsHeight?: number;
  authoringWidth?: number;
  instructionsHeight?: number;
  placeholdersHeight?: number;
}

type Size = keyof PaneSizes;
type Boundary = "steps" | "authoring" | "instructions" | "placeholders";
type Range = {
  key: Size;
  axis: "x" | "y";
  sign: number;
  min: number;
  max: number;
  value: number;
};
const clamp = (value: number, min: number, max: number) =>
  Math.round(Math.max(min, Math.min(value, Math.max(min, max))));

/** Shared dock boundaries. Only reader layout preferences are persisted here;
 * resizing never touches guide text, reader choices, or camera framing. */
export function setupPaneResizing(
  saved: PaneSizes | undefined,
  changed: () => void,
) {
  const workspace = document.querySelector<HTMLElement>(".workspace")!;
  const steps = workspace.querySelector<HTMLElement>(".steps-panel")!;
  const view = workspace.querySelector<HTMLElement>(".view-panel")!;
  const authoring = workspace.querySelector<HTMLElement>(".authoring-panels")!;
  const instructions = document.getElementById("build-log")!;
  const placeholders = document.getElementById("placeholders-panel")!;
  const requested: PaneSizes = {};
  for (const key of [
    "stepsWidth",
    "stepsHeight",
    "authoringWidth",
    "instructionsHeight",
    "placeholdersHeight",
  ] as const) {
    const value = saved?.[key];
    if (typeof value === "number" && Number.isFinite(value) && value > 0)
      requested[key] = value;
  }
  let ranges: Partial<Record<Boundary, Range>> = {};
  let pending = 0;
  let drag: {
    boundary: Boundary;
    pointer: number;
    start: number;
    range: Range;
    before: PaneSizes;
  } | null = null;
  const names: Record<Boundary, string> = {
    steps: "Build steps",
    authoring: "Source and placeholders",
    instructions: "Instructions",
    placeholders: "Placeholders",
  };
  steps.id ||= "steps-panel";
  authoring.id ||= "authoring-panels";
  const targets = { steps, authoring, instructions, placeholders };
  const handles = {} as Record<Boundary, HTMLDivElement>;
  for (const boundary of Object.keys(names) as Boundary[]) {
    const handle = document.createElement("div");
    handle.className = "pane-resizer";
    handle.tabIndex = 0;
    handle.setAttribute("role", "separator");
    handle.setAttribute("aria-label", `Resize ${names[boundary]}`);
    handle.setAttribute("aria-controls", targets[boundary].id);
    handle.title = `Resize ${names[boundary]} · Arrow keys adjust · Double-click to reset`;
    workspace.append(handle);
    handles[boundary] = handle;
    handle.onpointerdown = (event) => {
      const range = ranges[boundary];
      if (!range || event.button !== 0 || drag) return;
      event.preventDefault();
      handle.focus({ preventScroll: true });
      handle.setPointerCapture(event.pointerId);
      drag = {
        boundary,
        pointer: event.pointerId,
        start: range.axis === "x" ? event.clientX : event.clientY,
        range: { ...range },
        before: { ...requested },
      };
      handle.classList.add("dragging");
      document.body.classList.add("resizing-panes");
    };
    handle.onpointermove = (event) => {
      if (
        !drag ||
        drag.boundary !== boundary ||
        drag.pointer !== event.pointerId
      )
        return;
      const { range, start } = drag;
      const position = range.axis === "x" ? event.clientX : event.clientY;
      requested[range.key] = clamp(
        range.value + (position - start) * range.sign,
        range.min,
        range.max,
      );
      refresh();
    };
    const finish = (cancel: boolean) => {
      if (!drag || drag.boundary !== boundary) return;
      const { pointer, before } = drag;
      drag = null;
      if (cancel) {
        for (const key of Object.keys(requested) as Size[])
          delete requested[key];
        Object.assign(requested, before);
      }
      if (handle.hasPointerCapture(pointer))
        handle.releasePointerCapture(pointer);
      handle.classList.remove("dragging");
      document.body.classList.remove("resizing-panes");
      refresh();
      if (!cancel) changed();
    };
    handle.onpointerup = (event) => {
      if (drag?.pointer === event.pointerId) finish(false);
    };
    handle.onpointercancel = () => finish(true);
    handle.onlostpointercapture = () => finish(true);
    handle.ondblclick = () => {
      const range = ranges[boundary];
      if (!range) return;
      delete requested[range.key];
      refresh();
      changed();
    };
    handle.onkeydown = (event) => {
      if (event.key === "Escape" && drag) {
        event.preventDefault();
        event.stopPropagation();
        finish(true);
        return;
      }
      const range = ranges[boundary];
      if (!range) return;
      const minus = range.axis === "x" ? "ArrowLeft" : "ArrowUp";
      const plus = range.axis === "x" ? "ArrowRight" : "ArrowDown";
      if (![minus, plus, "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      requested[range.key] =
        event.key === "Home"
          ? range.min
          : event.key === "End"
            ? range.max
            : clamp(
                range.value +
                  (event.key === plus ? 1 : -1) *
                    range.sign *
                    (event.shiftKey ? 48 : 16),
                range.min,
                range.max,
              );
      refresh();
      changed();
    };
  }

  function setSize(property: string, value: number) {
    const pixels = `${value}px`;
    if (workspace.style.getPropertyValue(property) !== pixels)
      workspace.style.setProperty(property, pixels);
  }
  function refresh() {
    const bounds = workspace.getBoundingClientRect();
    const narrow = window.innerWidth <= 1000,
      mobile = window.innerWidth <= 650;
    const rightDocked =
      !workspace.classList.contains("source-hidden") ||
      (workspace.classList.contains("placeholders-open") &&
        !placeholders.classList.contains("collapsed"));
    const stepsMin = mobile ? 140 : 160;
    const stepsMax = mobile
      ? Math.min(420, bounds.height - 360)
      : Math.min(
          480,
          bounds.width -
            (narrow ? 220 : 300) -
            (!narrow && rightDocked ? 280 : 0),
        );
    const stepsSize = clamp(
      (mobile ? requested.stepsHeight : requested.stepsWidth) ??
        (mobile
          ? 190
          : window.innerWidth >= 1650
            ? 270
            : window.innerWidth <= 1250
              ? narrow
                ? 190
                : 210
              : 244),
      stepsMin,
      stepsMax,
    );
    const rightMin = Math.min(280, bounds.width - 24);
    const rightMax = narrow
      ? Math.min(720, bounds.width - 24)
      : Math.min(720, bounds.width - stepsSize - 300);
    const rightSize = clamp(
      requested.authoringWidth ??
        (window.innerWidth >= 1650
          ? 450
          : !narrow && window.innerWidth <= 1250
            ? 340
            : 390),
      rightMin,
      rightMax,
    );
    setSize(mobile ? "--steps-height" : "--steps-width", stepsSize);
    setSize("--authoring-width", rightSize);
    const viewHeight = view.getBoundingClientRect().height;
    const logMin = Math.min(140, viewHeight - 180),
      logMax = viewHeight - 180;
    const logSize = clamp(
      requested.instructionsHeight ??
        (mobile ? 180 : clamp(window.innerHeight * 0.26, 180, 260)),
      logMin,
      logMax,
    );
    setSize("--instructions-height", logSize);
    const authoringHeight = authoring.getBoundingClientRect().height;
    const placeholderMin = Math.min(140, Math.max(49, authoringHeight - 220));
    const placeholderMax = Math.max(placeholderMin, authoringHeight - 220);
    const placeholderSize = clamp(
      requested.placeholdersHeight ?? authoringHeight * 0.4,
      placeholderMin,
      placeholderMax,
    );
    setSize("--placeholders-height", placeholderSize);

    ranges = {
      steps: {
        key: mobile ? "stepsHeight" : "stepsWidth",
        axis: mobile ? "y" : "x",
        sign: mobile ? -1 : 1,
        min: stepsMin,
        max: stepsMax,
        value: stepsSize,
      },
    };
    if (rightDocked)
      ranges.authoring = {
        key: "authoringWidth",
        axis: "x",
        sign: -1,
        min: rightMin,
        max: rightMax,
        value: rightSize,
      };
    if (!instructions.classList.contains("collapsed"))
      ranges.instructions = {
        key: "instructionsHeight",
        axis: "y",
        sign: -1,
        min: logMin,
        max: logMax,
        value: logSize,
      };
    if (
      !placeholders.hidden &&
      !placeholders.classList.contains("collapsed") &&
      !workspace.classList.contains("source-hidden")
    )
      ranges.placeholders = {
        key: "placeholdersHeight",
        axis: "y",
        sign: -1,
        min: placeholderMin,
        max: placeholderMax,
        value: placeholderSize,
      };
    // A boundary stops at the center's minimum size instead of pushing its
    // opposite neighbor. Window resizing may clamp both from saved requests.
    if (!narrow && rightDocked)
      ranges.steps!.max = Math.min(480, bounds.width - rightSize - 300);
    for (const boundary of Object.keys(handles) as Boundary[]) {
      const handle = handles[boundary],
        range = ranges[boundary];
      if (!range && document.activeElement === handle) {
        const focus =
          boundary === "placeholders"
            ? document.getElementById("placeholder-collapse")
            : boundary === "instructions"
              ? document.getElementById("log-toggle")
              : document.getElementById("view-menu-trigger");
        focus?.focus({ preventScroll: true });
      }
      if (handle.hidden !== !range) handle.hidden = !range;
      if (!range) continue;
      const rect = targets[boundary].getBoundingClientRect();
      const vertical = range.axis === "x";
      const overlay =
        narrow && (boundary === "authoring" || boundary === "placeholders");
      handle.dataset.axis = range.axis;
      handle.setAttribute(
        "aria-orientation",
        vertical ? "vertical" : "horizontal",
      );
      handle.setAttribute("aria-valuemin", String(range.min));
      handle.setAttribute(
        "aria-valuemax",
        String(Math.max(range.min, range.max)),
      );
      handle.setAttribute("aria-valuenow", String(range.value));
      handle.setAttribute("aria-valuetext", `${range.value} pixels`);
      Object.assign(handle.style, {
        position: overlay ? "fixed" : "absolute",
        left: `${(vertical && boundary === "steps" ? rect.right : rect.left) - (overlay ? 0 : bounds.left) - (vertical ? 4 : 0)}px`,
        top: `${rect.top - (overlay ? 0 : bounds.top) - (vertical ? 0 : 4)}px`,
        width: `${vertical ? 8 : rect.width}px`,
        height: `${vertical ? rect.height : 8}px`,
      });
      handle.style.zIndex = overlay ? "13" : "3";
    }
  }
  function schedule() {
    if (!pending)
      pending = requestAnimationFrame(() => {
        pending = 0;
        refresh();
      });
  }
  const observer = new ResizeObserver(schedule);
  [workspace, steps, view, authoring, instructions, placeholders].forEach(
    (node) => observer.observe(node),
  );
  const visibility = new MutationObserver(schedule);
  [workspace, instructions, placeholders].forEach((node) =>
    visibility.observe(node, {
      attributes: true,
      attributeFilter: ["hidden", "class"],
    }),
  );
  window.addEventListener("resize", schedule);
  refresh();
  return { sizes: (): PaneSizes => ({ ...requested }) };
}
