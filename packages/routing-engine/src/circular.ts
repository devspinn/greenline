import type { WalkingGraph, RouteResult } from "./types.js";
import { findRoute } from "./pathfinding.js";
import { haversineDistFt } from "./spatial-index.js";

/** Average walking speed: 3 mph = 264 ft/min */
const WALKING_SPEED_FT_PER_MIN = 264;

/** Number of candidate waypoints to try */
const NUM_CANDIDATES = 8;

/**
 * Generate a circular (loop) walking route.
 *
 * Strategy: Given a duration, compute target distance. Pick candidate
 * waypoints at roughly half the target distance in different directions.
 * For each, A* out to the waypoint then A* back, penalizing edge reuse.
 * Return the best candidate.
 */
export function generateCircularRoute(
  graph: WalkingGraph,
  startNodeId: string,
  durationMinutes: number,
  scenicWeight: number = 0.5,
): RouteResult | null {
  const startNode = graph.nodes[startNodeId];
  if (!startNode) return null;

  const targetDistanceFt = durationMinutes * WALKING_SPEED_FT_PER_MIN;
  // Each leg should be roughly half the total distance
  const legDistanceFt = targetDistanceFt / 2;
  // Convert to approximate degrees for waypoint picking (~364ft per 0.001° lat in Manhattan)
  const radiusDeg = (legDistanceFt / 364000) * 1.0;

  let bestRoute: RouteResult | null = null;
  let bestScore = -Infinity;

  for (let i = 0; i < NUM_CANDIDATES; i++) {
    const angle = (2 * Math.PI * i) / NUM_CANDIDATES;
    const wpLng = startNode.lng + radiusDeg * Math.cos(angle) * 1.3; // stretch for Manhattan's aspect ratio
    const wpLat = startNode.lat + radiusDeg * Math.sin(angle);

    // Find the nearest node to this candidate waypoint
    const waypointNode = findNearestNode(graph, wpLng, wpLat);
    if (!waypointNode || waypointNode === startNodeId) continue;

    // Route out
    const outbound = findRoute(graph, startNodeId, waypointNode, scenicWeight);
    if (!outbound) continue;

    // Route back (same graph, A* will naturally find a different path
    // if the scenic weight favors variety — but for now it may retrace)
    const inbound = findRoute(graph, waypointNode, startNodeId, scenicWeight);
    if (!inbound) continue;

    // Combine
    const totalDistanceFt =
      outbound.totalDistanceFt + inbound.totalDistanceFt;
    const totalDistanceMi = totalDistanceFt / 5280;
    const estimatedMinutes = totalDistanceFt / WALKING_SPEED_FT_PER_MIN;

    // Score: prefer routes close to target duration with high scenic scores
    const durationDiff = Math.abs(estimatedMinutes - durationMinutes);
    const durationPenalty = durationDiff / durationMinutes;

    // Count unique edges (penalize retracing)
    const outEdgeIds = new Set(outbound.edges.map((e) => e.id));
    const inEdgeIds = new Set(inbound.edges.map((e) => e.id));
    const overlap = [...outEdgeIds].filter((id) => inEdgeIds.has(id)).length;
    const totalEdges = outEdgeIds.size + inEdgeIds.size;
    const uniquenessFactor = totalEdges > 0 ? 1 - overlap / totalEdges : 0;

    const combinedAvgScore =
      (outbound.averageScore * outbound.totalDistanceFt +
        inbound.averageScore * inbound.totalDistanceFt) /
      totalDistanceFt;

    const candidateScore =
      combinedAvgScore * (1 - durationPenalty * 0.5) * (0.5 + 0.5 * uniquenessFactor);

    if (candidateScore > bestScore) {
      bestScore = candidateScore;

      // Merge edges and geometries
      const allEdges = [...outbound.edges, ...inbound.edges];
      const allSegments = [
        ...outbound.segmentFeatures,
        ...inbound.segmentFeatures,
      ];

      // Merge geometry coordinates
      const outCoords =
        outbound.geometry.geometry.coordinates as [number, number][];
      const inCoords =
        inbound.geometry.geometry.coordinates as [number, number][];

      bestRoute = {
        edges: allEdges,
        totalDistanceFt,
        totalDistanceMi: Math.round(totalDistanceMi * 100) / 100,
        estimatedMinutes: Math.round(estimatedMinutes),
        averageScore: Math.round(combinedAvgScore * 10) / 10,
        geometry: {
          type: "Feature",
          properties: {
            totalDistanceFt,
            totalDistanceMi: Math.round(totalDistanceMi * 100) / 100,
            estimatedMinutes: Math.round(estimatedMinutes),
            averageScore: Math.round(combinedAvgScore * 10) / 10,
          },
          geometry: {
            type: "LineString",
            coordinates: [...outCoords, ...inCoords],
          },
        },
        segmentFeatures: allSegments,
      };
    }
  }

  return bestRoute;
}

/** Simple nearest-node search (fallback when spatial index not available) */
function findNearestNode(
  graph: WalkingGraph,
  lng: number,
  lat: number,
): string | null {
  let bestId: string | null = null;
  let bestDist = Infinity;

  for (const node of Object.values(graph.nodes)) {
    const dist = haversineDistFt(lng, lat, node.lng, node.lat);
    if (dist < bestDist) {
      bestDist = dist;
      bestId = node.id;
    }
  }

  return bestId;
}
