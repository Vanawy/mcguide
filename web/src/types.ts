/** The serialized Rust boundary. Domain rules live in mcguide-core/engine. */
export type Position = [number, number, number];
export interface BlockState {
  id: string;
  properties: Record<string, string>;
}
export interface PlacedBlock {
  pos: Position;
  state: BlockState;
}
export type TextToken =
  | { type: "text"; text: string }
  | {
      type: "reference";
      id: string;
      label: string;
      kind: string;
      known: boolean;
    };
export interface Step {
  title: string;
  description: string;
  title_tokens: TextToken[];
  description_tokens: TextToken[];
  start_line: number;
  end_line: number;
  added: PlacedBlock[];
  removed: PlacedBlock[];
}
export interface Guide {
  title: string;
  title_tokens: TextToken[];
  minecraft: string;
  steps: Step[];
}
export interface Diagnostic {
  severity: "error" | "warning";
  code: string;
  message: string;
  span: { line: number; column: number; length: number };
  step: number | null;
  position: Position | null;
}
export interface Compilation {
  guide: Guide | null;
  diagnostics: Diagnostic[];
}
export interface MaterialChange {
  operation: "add" | "remove";
  state: BlockState;
  positions: Position[];
}
export interface Snapshot {
  step: number;
  blocks: PlacedBlock[];
  added: PlacedBlock[];
  removed: PlacedBlock[];
  changes: MaterialChange[];
  bounds: [Position, Position] | null;
}
export interface CatalogEntry {
  id: string;
  label: string;
  kind: "item" | "block";
}
export type SliceRanges = [
  [number, number] | null,
  [number, number] | null,
  [number, number] | null,
];
