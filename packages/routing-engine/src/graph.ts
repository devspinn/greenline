import type { GraphJSON, WalkingGraph, AdjacencyEntry } from "./types.js";

/**
 * Load a WalkingGraph from the compact JSON format produced by process-lion.ts
 */
export function loadGraph(data: GraphJSON): WalkingGraph {
  const nodes: WalkingGraph["nodes"] = {};
  for (const [id, coords] of Object.entries(data.nodes)) {
    nodes[id] = { id, lng: coords.lng, lat: coords.lat };
  }

  const edges = data.edges.map((e) => ({
    id: e.id,
    from: e.from,
    to: e.to,
    street: e.street,
    lengthFt: e.lengthFt,
    score: e.score,
    geometry: e.geometry,
  }));

  // Build adjacency lists (undirected — can walk both ways on any street)
  const adjacency: Record<string, AdjacencyEntry[]> = {};
  for (const id of Object.keys(nodes)) {
    adjacency[id] = [];
  }

  for (let i = 0; i < edges.length; i++) {
    const edge = edges[i];
    adjacency[edge.from]?.push({ edgeIndex: i, neighborId: edge.to });
    adjacency[edge.to]?.push({ edgeIndex: i, neighborId: edge.from });
  }

  return { nodes, edges, adjacency };
}
