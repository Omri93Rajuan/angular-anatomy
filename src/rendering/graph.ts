export type GraphNode = {
  id: string;
  name: string;
  kind: string;
  sub?: string;
};
export type GraphEdge = { producer: string; consumer: string };

/** Pure, bounded layered layout; rendering owns DOM/SVG separately. */
export function graphLayout(nodes: GraphNode[], edges: GraphEdge[]) {
  const ids = new Set(nodes.map((n) => n.id));
  const incoming = new Map(nodes.map((n) => [n.id, 0]));
  const out = new Map<string, string[]>();
  const rank = new Map(nodes.map((n) => [n.id, 0]));
  for (const edge of edges) {
    if (
      !ids.has(edge.producer) ||
      !ids.has(edge.consumer) ||
      edge.producer === edge.consumer
    )
      continue;
    incoming.set(edge.consumer, incoming.get(edge.consumer)! + 1);
    const targets = out.get(edge.producer) || [];
    targets.push(edge.consumer);
    out.set(edge.producer, targets);
  }
  const queue = nodes.filter((n) => !incoming.get(n.id)).map((n) => n.id);
  for (let index = 0; index < queue.length; index++) {
    const id = queue[index]!;
    for (const child of out.get(id) || []) {
      rank.set(
        child,
        Math.min(12, Math.max(rank.get(child)!, rank.get(id)! + 1)),
      );
      incoming.set(child, incoming.get(child)! - 1);
      if (incoming.get(child) === 0) queue.push(child);
    }
  }
  const rows = new Map<number, number>();
  const positions = new Map<string, { x: number; y: number }>();
  for (const node of nodes) {
    const column = rank.get(node.id) || 0;
    const row = rows.get(column) || 0;
    rows.set(column, row + 1);
    positions.set(node.id, { x: 24 + column * 212, y: 24 + row * 76 });
  }
  return positions;
}
