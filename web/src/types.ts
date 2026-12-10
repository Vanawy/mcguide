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
export interface MarkerAnchor {
  kind: MarkerKind;
  pos: Position;
  id: string;
}
export interface PlacedMarker extends MarkerAnchor {
  quantity: number;
}
export type MarkerKind = "item" | "mob";
export type MaterialKind = "block" | MarkerKind;
export type TextToken =
  | { type: "text"; text: string }
  | { type: "coordinate"; label: string; min: Position; max: Position }
  | {
      type: "reference";
      id: string;
      label: string;
      kind: string;
      known: boolean;
    };
export interface Step {
  title: string;
  exclude_materials: boolean;
  description: string;
  title_tokens: TextToken[];
  description_tokens: TextToken[];
  start_line: number;
  end_line: number;
  added: PlacedBlock[];
  removed: PlacedBlock[];
  markers_added: PlacedMarker[];
  markers_removed: PlacedMarker[];
}
export interface Guide {
  version: number;
  name: string | null;
  placeholders: string[];
  marker_anchors: MarkerAnchor[];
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
  version: number | null;
  name: string | null;
  requested_budget: string | null;
  operations: string;
}
export type ReaderChoice =
  | { kind: "unassigned" }
  | { kind: "none" }
  | { kind: "block"; state: BlockState };
export type ReaderChoices = Record<string, ReaderChoice>;
export interface ResourceSummary {
  rows: {
    kind: MaterialKind;
    id: string;
    label: string;
    quantity: number;
    unassigned: boolean;
  }[];
  unassigned_supplies: { id: string; label: string }[];
  incomplete: boolean;
}
export interface PreparedGuide {
  source: string | null;
  compilation: Compilation;
  changed: boolean;
  notices: string[];
}
export interface MaterialChange {
  kind: MaterialKind;
  markers: PlacedMarker[];
  operation: "add" | "remove";
  id: string;
  count: number;
  variants: MaterialVariant[];
}
export interface MaterialVariant {
  state: BlockState;
  positions: Position[];
  automatic_connections: boolean;
}
export interface Snapshot {
  markers: PlacedMarker[];
  marker_anchors: MarkerAnchor[];
  step: number;
  blocks: PlacedBlock[];
  added: PlacedBlock[];
  removed: PlacedBlock[];
  markers_added: PlacedMarker[];
  markers_removed: PlacedMarker[];
  changes: MaterialChange[];
  bounds: [Position, Position] | null;
}
export interface CatalogEntry {
  id: string;
  label: string;
  kind: MaterialKind | "placeholder";
}
export type SliceRanges = [
  [number, number] | null,
  [number, number] | null,
  [number, number] | null,
];
