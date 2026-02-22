/** A node in the walking graph (intersection or endpoint) */
export interface GraphNode {
  id: string;
  lng: number;
  lat: number;
}

/** An edge in the walking graph (street segment) */
export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  street: string;
  lengthFt: number;
  score: number; // 0–90 base score, pre-baked at build time
  geometry: [number, number][]; // [lng, lat] coordinate pairs
}

/** The full walking graph loaded from JSON */
export interface WalkingGraph {
  nodes: Record<string, GraphNode>;
  edges: GraphEdge[];
  adjacency: Record<string, AdjacencyEntry[]>;
}

export interface AdjacencyEntry {
  edgeIndex: number;
  neighborId: string;
}

/** Compact JSON format output by process-lion script */
export interface GraphJSON {
  nodes: Record<string, { lng: number; lat: number }>;
  edges: {
    id: string;
    from: string;
    to: string;
    street: string;
    lengthFt: number;
    score: number;
    geometry: [number, number][];
  }[];
}

/** Result of a pathfinding query */
export interface RouteResult {
  edges: GraphEdge[];
  totalDistanceFt: number;
  totalDistanceMi: number;
  estimatedMinutes: number;
  averageScore: number;
  geometry: GeoJSON.Feature<GeoJSON.LineString>;
  segmentFeatures: GeoJSON.Feature<GeoJSON.LineString>[];
}

/** Parameters for point-to-point routing */
export interface RouteParams {
  startLng: number;
  startLat: number;
  endLng: number;
  endLat: number;
  scenicWeight?: number; // 0–1, default 0.5
}

/** Parameters for circular route generation */
export interface CircularRouteParams {
  startLng: number;
  startLat: number;
  durationMinutes: number;
  scenicWeight?: number;
}
