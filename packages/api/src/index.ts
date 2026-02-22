import { serve } from "@hono/node-server";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadGraph, SpatialIndex } from "@greenline/routing-engine";
import type { GraphJSON } from "@greenline/routing-engine";
import { createApp } from "./server.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Load the pre-processed graph
const graphPath = resolve(__dirname, "../../../data/lion/manhattan-graph.json");
console.log("Loading graph from", graphPath);

let graphData: GraphJSON;
try {
  graphData = JSON.parse(readFileSync(graphPath, "utf-8"));
} catch (e) {
  console.error("Failed to load manhattan-graph.json");
  console.error("Run `pnpm process-lion` first to generate the graph data.");
  process.exit(1);
}

const graph = loadGraph(graphData);
console.log(
  `Graph loaded: ${Object.keys(graph.nodes).length} nodes, ${graph.edges.length} edges`,
);

const spatialIndex = new SpatialIndex(graph);
console.log("Spatial index built");

const app = createApp({ graph, spatialIndex });
const port = 3002;

serve({
  fetch: app.fetch,
  hostname: "0.0.0.0",
  port,
});

console.log(`API server running on http://0.0.0.0:${port}`);
