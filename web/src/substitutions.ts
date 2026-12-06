import type { BlockState, PlacedBlock, ReaderChoices, Snapshot } from "./types";
export const isPlaceholder = (id: string) => id.startsWith("placeholder:");
export const placeholderLabel = (id: string) =>
  id
    .slice(12)
    .split(/[_/.\-]+/)
    .filter(Boolean)
    .map((s) => (s ? s[0].toUpperCase() + s.slice(1) : ""))
    .join(" ") || id;
export function resolvedState(
  state: BlockState,
  choices: ReaderChoices,
): BlockState | null {
  if (!isPlaceholder(state.id)) return state;
  const choice = choices[state.id];
  return choice?.kind === "none"
    ? null
    : choice?.kind === "block"
      ? choice.state
      : state;
}
export function resolvedBlocks(blocks: PlacedBlock[], choices: ReaderChoices) {
  return blocks.flatMap((block) => {
    const state = resolvedState(block.state, choices);
    return state ? [{ pos: block.pos, state }] : [];
  });
}
export function resolvedSnapshot(
  snapshot: Snapshot,
  choices: ReaderChoices,
): Snapshot {
  return {
    ...snapshot,
    blocks: resolvedBlocks(snapshot.blocks, choices),
    added: resolvedBlocks(snapshot.added, choices),
    removed: resolvedBlocks(snapshot.removed, choices),
  };
}
