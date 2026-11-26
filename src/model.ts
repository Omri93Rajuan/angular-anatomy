export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface ComponentNode {
  id: string;
  /** `dom` is a clearly-labelled production fallback, never an inferred Angular component. */
  kind: "component" | "dom";
  name: string;
  tag: string;
  version: string;
  parent: string | null;
  visualParent: string | null;
  rect: Rect;
  depth: number;
  directives: string[];
  strategy: string;
  standalone: boolean | null;
  dom: {
    id: string | null;
    classes: string[];
    attributes: { name: string; value: string }[];
    likelyComponent: boolean;
    box: { margin: string; border: string; padding: string; content: string };
  };
}
export interface Capabilities {
  components: boolean;
  legacy: boolean;
  owner: boolean;
  injector: boolean;
  providers: boolean;
  resolution: boolean;
  dependencies: boolean;
  signalFields: boolean;
  signalGraph: boolean;
}
export interface Snapshot {
  schema: 1;
  status: "ok" | "limited" | "not-angular";
  version: string;
  versions: string[];
  capabilities: Capabilities;
  nodes: ComponentNode[];
  scanned: number;
  truncated: boolean;
  viewport: { w: number; h: number };
  warnings: string[];
  visual?: VisualCapture;
}
export interface Provider {
  name: string;
  kind: string;
  multi: boolean | null;
}
export interface InjectorNode {
  id: string;
  name: string;
  kind: string;
  providers: Provider[] | null;
}
export interface Dependency {
  name: string;
  flags: string[];
  injectorId: string | null;
  instanceId: string | null;
}
export interface SignalNode {
  id: string;
  name: string;
  kind: string;
  value?: string;
}
export interface SignalGraph {
  mode: "graph" | "fields" | "unavailable";
  nodes: SignalNode[];
  edges: { producer: string; consumer: string }[];
  note: string;
}
export interface Detail {
  id: string;
  name: string;
  injectors: InjectorNode[];
  dependencies: Dependency[] | null;
  signals: SignalGraph;
  warnings: string[];
}
export type Request =
  | {
      kind: "snapshot";
      visual?: boolean;
      visualBudget?: "standard" | "expanded";
    }
  | { kind: "detail"; id: string; values: boolean }
  | { kind: "reveal"; id: string }
  | { kind: "highlight"; id: string; durationMs?: number }
  | { kind: "pick-start"; timeoutMs?: number }
  | { kind: "pick-result" }
  | { kind: "pick-cancel" }
  | { kind: "watch-start" }
  | { kind: "watch-result" }
  | { kind: "watch-stop" };
export type Reply =
  | Snapshot
  | Detail
  | { revealed: boolean }
  | { highlighted: boolean }
  | { picking: "active" | "selected" | "cancelled"; id?: string }
  | { watching: boolean; revision: number };
export interface PaintStyle {
  [key: string]: string;
}
export interface SvgShape {
  tag: string;
  attrs: Record<string, string>;
  children: SvgShape[];
  text?: string;
}
export interface PaintItem {
  owner: string;
  kind: "box" | "frame" | "text" | "image" | "svg";
  rect: Rect;
  clip: Rect;
  style: PaintStyle;
  text?: string;
  image?: string;
  svg?: SvgShape;
  depth?: number;
  order: number;
}
export interface VisualCapture {
  items: PaintItem[];
  background: string;
  truncated: boolean;
  omitted: number;
  notes: string[];
  budget: "standard" | "expanded";
}
