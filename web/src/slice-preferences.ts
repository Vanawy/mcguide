import type { SliceRanges } from "./types";

/** IndexedDB settings outlive application versions and are untrusted at runtime.
 * Recover only malformed slice fields; never reset the guide or valid filters. */
export function restoreSlicePreferences(value: unknown): {
  axis: number;
  ranges: SliceRanges;
} {
  const settings =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};
  const axis =
    typeof settings.axis === "number" &&
    Number.isInteger(settings.axis) &&
    settings.axis >= 0 &&
    settings.axis <= 2
      ? settings.axis
      : 1;
  const savedRanges = Array.isArray(settings.ranges) ? settings.ranges : [];
  function range(index: number): [number, number] | null {
    const saved = savedRanges[index];
    return Array.isArray(saved) &&
      saved.length === 2 &&
      Number.isSafeInteger(saved[0]) &&
      Number.isSafeInteger(saved[1]) &&
      saved[0] <= saved[1]
      ? [saved[0], saved[1]]
      : null;
  }
  return { axis, ranges: [range(0), range(1), range(2)] };
}
