import type { WalkingGraph } from "@greenline/routing-engine";
import type { SpatialIndex } from "@greenline/routing-engine";

export interface AppContext {
  graph: WalkingGraph;
  spatialIndex: SpatialIndex;
}
