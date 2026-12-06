import type { Step } from "./types";

export interface StepGroup {
  start: number;
  end: number;
  change: number;
}

/** Reader grouping never mutates authored steps or their replay indices. */
export function stepGroups(steps: Step[], combine: boolean): StepGroup[] {
  if (!combine)
    return steps.map((_, index) => ({
      start: index,
      end: index,
      change: index,
    }));
  const groups: StepGroup[] = [];
  let start = 0;
  steps.forEach((step, index) => {
    if (!step.added.length && !step.removed.length) return;
    groups.push({ start, end: index, change: index });
    start = index + 1;
  });
  if (start < steps.length) {
    if (groups.length) groups[groups.length - 1].end = steps.length - 1;
    else
      groups.push({
        start: 0,
        end: steps.length - 1,
        change: steps.length - 1,
      });
  }
  return groups;
}

export function groupAt(
  groups: StepGroup[],
  index: number,
): StepGroup | undefined {
  return (
    groups.find((group) => index >= group.start && index <= group.end) ??
    groups[0]
  );
}

export function stepLabel(group: StepGroup): string {
  return group.start === group.end
    ? `Step ${group.start + 1}`
    : `Steps ${group.start + 1}–${group.end + 1}`;
}
