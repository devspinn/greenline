import type { WalkingGraph, GraphEdge, RouteResult } from "./types.js";
import { edgeCost, MAX_SCORE } from "./scoring.js";
import { haversineDistFt } from "./spatial-index.js";

/** Average walking speed: 3 mph = 264 ft/min */
const WALKING_SPEED_FT_PER_MIN = 264;

/**
 * A* pathfinding on the walking graph.
 *
 * Cost = lengthFt * (1 + (1 - normalizedScore) * scenicWeight * SCENIC_FACTOR)
 * Heuristic = straight-line distance to goal (admissible, never overestimates)
 */
export function findRoute(
  graph: WalkingGraph,
  startNodeId: string,
  endNodeId: string,
  scenicWeight: number = 0.5,
): RouteResult | null {
  const endNode = graph.nodes[endNodeId];
  if (!endNode) return null;

  // Priority queue (binary heap would be faster, but array is fine for ~13K nodes)
  const openSet = new Map<string, { f: number; g: number }>();
  const cameFrom = new Map<string, { nodeId: string; edgeIndex: number }>();
  const gScore = new Map<string, number>();

  gScore.set(startNodeId, 0);
  openSet.set(startNodeId, {
    f: heuristic(graph, startNodeId, endNodeId),
    g: 0,
  });

  while (openSet.size > 0) {
    // Find node with lowest f score
    let currentId = "";
    let currentF = Infinity;
    for (const [id, { f }] of openSet) {
      if (f < currentF) {
        currentF = f;
        currentId = id;
      }
    }

    if (currentId === endNodeId) {
      return reconstructPath(graph, cameFrom, endNodeId, scenicWeight);
    }

    openSet.delete(currentId);

    const neighbors = graph.adjacency[currentId];
    if (!neighbors) continue;

    const currentG = gScore.get(currentId) ?? Infinity;

    for (const { edgeIndex, neighborId } of neighbors) {
      const edge = graph.edges[edgeIndex];
      const cost = edgeCost(edge.lengthFt, edge.score, scenicWeight);
      const tentativeG = currentG + cost;

      if (tentativeG < (gScore.get(neighborId) ?? Infinity)) {
        cameFrom.set(neighborId, { nodeId: currentId, edgeIndex });
        gScore.set(neighborId, tentativeG);
        const f = tentativeG + heuristic(graph, neighborId, endNodeId);
        openSet.set(neighborId, { f, g: tentativeG });
      }
    }
  }

  return null; // No path found
}

function heuristic(
  graph: WalkingGraph,
  fromId: string,
  toId: string,
): number {
  const from = graph.nodes[fromId];
  const to = graph.nodes[toId];
  if (!from || !to) return 0;
  return haversineDistFt(from.lng, from.lat, to.lng, to.lat);
}

function reconstructPath(
  graph: WalkingGraph,
  cameFrom: Map<string, { nodeId: string; edgeIndex: number }>,
  endNodeId: string,
  scenicWeight: number,
): RouteResult {
  const edgeIndices: number[] = [];
  let current = endNodeId;

  while (cameFrom.has(current)) {
    const prev = cameFrom.get(current)!;
    edgeIndices.unshift(prev.edgeIndex);
    current = prev.nodeId;
  }

  const edges: GraphEdge[] = edgeIndices.map((i) => graph.edges[i]);
  const totalDistanceFt = edges.reduce((sum, e) => sum + e.lengthFt, 0);
  const totalDistanceMi = totalDistanceFt / 5280;
  const estimatedMinutes = totalDistanceFt / WALKING_SPEED_FT_PER_MIN;

  // Weighted average score (weighted by segment length)
  const totalWeightedScore = edges.reduce(
    (sum, e) => sum + e.score * e.lengthFt,
    0,
  );
  const averageScore =
    totalDistanceFt > 0 ? totalWeightedScore / totalDistanceFt : 0;

  // Build segment features for color-coded rendering
  const segmentFeatures = edges.map(
    (edge): GeoJSON.Feature<GeoJSON.LineString> => ({
      type: "Feature",
      properties: {
        id: edge.id,
        street: edge.street,
        score: edge.score,
        normalizedScore: edge.score / MAX_SCORE,
        lengthFt: edge.lengthFt,
      },
      geometry: {
        type: "LineString",
        coordinates: edge.geometry,
      },
    }),
  );

  // Build full route geometry
  const allCoords: [number, number][] = [];
  for (const edge of edges) {
    // Check if we need to reverse the edge geometry
    if (allCoords.length > 0) {
      const lastCoord = allCoords[allCoords.length - 1];
      const firstOfEdge = edge.geometry[0];
      const lastOfEdge = edge.geometry[edge.geometry.length - 1];

      const distToFirst = Math.abs(lastCoord[0] - firstOfEdge[0]) + Math.abs(lastCoord[1] - firstOfEdge[1]);
      const distToLast = Math.abs(lastCoord[0] - lastOfEdge[0]) + Math.abs(lastCoord[1] - lastOfEdge[1]);

      if (distToLast < distToFirst) {
        // Edge is reversed — add coords in reverse order
        for (let i = edge.geometry.length - 1; i >= 0; i--) {
          allCoords.push(edge.geometry[i]);
        }
      } else {
        allCoords.push(...edge.geometry);
      }
    } else {
      allCoords.push(...edge.geometry);
    }
  }

  const geometry: GeoJSON.Feature<GeoJSON.LineString> = {
    type: "Feature",
    properties: {
      totalDistanceFt,
      totalDistanceMi: Math.round(totalDistanceMi * 100) / 100,
      estimatedMinutes: Math.round(estimatedMinutes),
      averageScore: Math.round(averageScore * 10) / 10,
    },
    geometry: {
      type: "LineString",
      coordinates: allCoords,
    },
  };

  return {
    edges,
    totalDistanceFt,
    totalDistanceMi: Math.round(totalDistanceMi * 100) / 100,
    estimatedMinutes: Math.round(estimatedMinutes),
    averageScore: Math.round(averageScore * 10) / 10,
    geometry,
    segmentFeatures,
  };
}
