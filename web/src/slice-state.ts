import type { SliceRanges } from "./types";

export type Axis = 0 | 1 | 2;
export type Endpoint = 0 | 1;
export type SliceLimits = [
  [number, number],
  [number, number],
  [number, number],
];
export interface Inspection {
  ranges: SliceRanges;
  outsideOpacity: number;
  tool: "navigation" | "slices";
  propertiesOpen: boolean;
  slicesVisited: boolean;
}

export function newInspection(): Inspection {
  return {
    ranges: [null, null, null],
    outsideOpacity: 0,
    tool: "navigation",
    propertiesOpen: false,
    slicesVisited: false,
  };
}

/** Recover only valid inspection fields. Old shared interface preferences are
 * intentionally not an input: one tab must never recover another tab's cuts. */
export function restoreInspection(value: unknown): Inspection {
  const state = newInspection();
  if (!value || typeof value !== "object") return state;
  const saved = value as Record<string, unknown>;
  if (Array.isArray(saved.ranges))
    for (const axis of [0, 1, 2] as const) {
      const range = saved.ranges[axis];
      if (
        Array.isArray(range) &&
        range.length === 2 &&
        Number.isSafeInteger(range[0]) &&
        Number.isSafeInteger(range[1]) &&
        range[0] <= range[1]
      )
        state.ranges[axis] = [range[0], range[1]];
    }
  if (
    typeof saved.outsideOpacity === "number" &&
    Number.isFinite(saved.outsideOpacity)
  )
    state.outsideOpacity = Math.max(0, Math.min(100, saved.outsideOpacity));
  state.tool = saved.tool === "slices" ? "slices" : "navigation";
  state.propertiesOpen = saved.propertiesOpen === true;
  state.slicesVisited = saved.slicesVisited === true || state.tool === "slices";
  return state;
}

export function fitRanges(
  ranges: SliceRanges,
  limits: SliceLimits,
): SliceRanges {
  return ranges.map((range, axis) => {
    if (!range) return null;
    const [min, max] = limits[axis];
    const lower = Math.max(min, Math.min(max, range[0]));
    const upper = Math.max(lower, Math.min(max, range[1]));
    return lower === min && upper === max ? null : [lower, upper];
  }) as SliceRanges;
}

/** Endpoints stop at their opposite endpoint; they never push it along. Null
 * means the full guide interval and is normalized again after each edit. */
export function moveBoundary(
  ranges: SliceRanges,
  limits: SliceLimits,
  axis: Axis,
  side: Endpoint,
  value: number,
): SliceRanges {
  const next = fitRanges(ranges, limits);
  if (!Number.isSafeInteger(value)) return next;
  const range = [...(next[axis] ?? limits[axis])] as [number, number];
  const min = side === 0 ? limits[axis][0] : range[0];
  const max = side === 1 ? limits[axis][1] : range[1];
  range[side] = Math.max(min, Math.min(max, value));
  next[axis] = range;
  return fitRanges(next, limits);
}

const recoveryKey = "mcguide-inspection";
export function recoverInspection(
  workspace: string,
  fallback: unknown,
): Inspection {
  try {
    const saved = JSON.parse(sessionStorage.getItem(recoveryKey) ?? "null");
    if (saved?.workspace === workspace) return restoreInspection(saved.state);
  } catch {
    /* The draft remains a valid recovery source when storage is denied. */
  }
  return restoreInspection(fallback);
}
export function saveInspection(workspace: string, state: Inspection): boolean {
  try {
    sessionStorage.setItem(recoveryKey, JSON.stringify({ workspace, state }));
    return true;
  } catch {
    return false;
  }
}
