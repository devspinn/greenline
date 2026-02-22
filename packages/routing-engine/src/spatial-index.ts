import type { WalkingGraph, GraphNode } from "./types.js";

/**
 * Simple grid-based spatial index for snapping lat/lng to nearest graph node.
 * Manhattan is roughly 2.3 x 13.4 miles. A 0.001° grid cell is ~365ft (lat) x ~280ft (lng).
 */

const GRID_RESOLUTION = 0.001; // ~300ft cells

interface GridCell {
  nodeIds: string[];
}

export class SpatialIndex {
  private grid = new Map<string, GridCell>();
  private nodes: Record<string, GraphNode>;

  constructor(graph: WalkingGraph) {
    this.nodes = graph.nodes;
    for (const node of Object.values(graph.nodes)) {
      const key = this.cellKey(node.lng, node.lat);
      let cell = this.grid.get(key);
      if (!cell) {
        cell = { nodeIds: [] };
        this.grid.set(key, cell);
      }
      cell.nodeIds.push(node.id);
    }
  }

  private cellKey(lng: number, lat: number): string {
    const col = Math.floor(lng / GRID_RESOLUTION);
    const row = Math.floor(lat / GRID_RESOLUTION);
    return `${col},${row}`;
  }

  /** Find the nearest node to a given lng/lat. Searches surrounding cells. */
  findNearest(lng: number, lat: number): GraphNode | null {
    let bestNode: GraphNode | null = null;
    let bestDist = Infinity;

    const col = Math.floor(lng / GRID_RESOLUTION);
    const row = Math.floor(lat / GRID_RESOLUTION);

    // Search 5x5 grid of cells centered on the target
    for (let dc = -2; dc <= 2; dc++) {
      for (let dr = -2; dr <= 2; dr++) {
        const key = `${col + dc},${row + dr}`;
        const cell = this.grid.get(key);
        if (!cell) continue;

        for (const nodeId of cell.nodeIds) {
          const node = this.nodes[nodeId];
          if (!node) continue;
          const dist = haversineDistFt(lng, lat, node.lng, node.lat);
          if (dist < bestDist) {
            bestDist = dist;
            bestNode = node;
          }
        }
      }
    }

    return bestNode;
  }
}

/** Haversine distance in feet between two lng/lat points */
export function haversineDistFt(
  lng1: number,
  lat1: number,
  lng2: number,
  lat2: number,
): number {
  const R = 20902231; // Earth radius in feet
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
