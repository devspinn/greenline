/**
 * process-lion.ts
 *
 * Reads filtered6.geojson (LION street centerline data) and optionally
 * MapPLUTO lot data, computes walkability scores for each segment,
 * and outputs a compact manhattan-graph.json for the routing engine.
 *
 * Usage: pnpm process-lion
 */

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

// Import scoring functions from the routing engine
import {
  scorePedestrianPriority,
  scoreStreetNarrowness,
  scoreLowTraffic,
  scoreLandUse,
  scoreBikeInfra,
} from "../packages/routing-engine/src/scoring.js";

// ——— Paths ———
const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = resolve(__dirname, "../data");
const LION_PATH = resolve(DATA_DIR, "lion/filtered6.geojson");
const PLUTO_PATH = resolve(DATA_DIR, "pluto/mappluto.geojson");
const OUTPUT_PATH = resolve(DATA_DIR, "lion/manhattan-graph.json");

// ——— Types ———
interface LionFeature {
  type: "Feature";
  properties: Record<string, unknown>;
  geometry: {
    type: "LineString" | "MultiLineString";
    coordinates: number[][] | number[][][];
  };
}

interface LionGeoJSON {
  type: "FeatureCollection";
  features: LionFeature[];
}

interface PlutoFeature {
  type: "Feature";
  properties: { LandUse?: string };
  geometry: { type: string; coordinates: unknown };
}

interface PlutoGeoJSON {
  type: "FeatureCollection";
  features: PlutoFeature[];
}

interface OutputNode {
  lng: number;
  lat: number;
}

interface OutputEdge {
  id: string;
  from: string;
  to: string;
  street: string;
  lengthFt: number;
  score: number;
  geometry: [number, number][];
}

// ——— Feature type filter: exclude non-walkable segments ———
const NON_WALKABLE_FEATURE_TYPES = new Set([
  "1", // Expressway
  "2", // Ramp
  "3", // Tunnel
  "7", // Highway
  "A", // Alley (sometimes walkable but often not)
]);

// ——— Main ———
function main() {
  console.log("Loading LION data...");
  if (!existsSync(LION_PATH)) {
    console.error(`LION file not found at ${LION_PATH}`);
    console.error(
      "Copy filtered6.geojson from greenline-old/public/lion/ to data/lion/",
    );
    process.exit(1);
  }

  const lionRaw = readFileSync(LION_PATH, "utf-8");
  const lion: LionGeoJSON = JSON.parse(lionRaw);
  console.log(`Loaded ${lion.features.length} LION features`);

  // ——— Optional: Load MapPLUTO for land use scoring ———
  let plutoIndex: Map<string, string[]> | null = null;
  if (existsSync(PLUTO_PATH)) {
    console.log("Loading MapPLUTO data for land use scoring...");
    try {
      const plutoRaw = readFileSync(PLUTO_PATH, "utf-8");
      const pluto: PlutoGeoJSON = JSON.parse(plutoRaw);
      console.log(`Loaded ${pluto.features.length} MapPLUTO lots`);
      plutoIndex = buildPlutoSpatialIndex(pluto);
      console.log(`Built PLUTO spatial index with ${plutoIndex.size} cells`);
    } catch (e) {
      console.warn("Failed to load MapPLUTO, continuing without land use scores:", e);
    }
  } else {
    console.log("MapPLUTO not found, using default land use scores");
  }

  // ——— Process features ———
  const nodes: Record<string, OutputNode> = {};
  const edges: OutputEdge[] = [];
  let skipped = 0;

  for (const feature of lion.features) {
    const props = feature.properties;
    const featureTyp = String(props.FeatureTyp ?? "").trim();
    const nonPed = String(props.NonPed ?? "").trim();

    // Skip non-walkable segments
    if (NON_WALKABLE_FEATURE_TYPES.has(featureTyp)) {
      skipped++;
      continue;
    }
    // Skip segments explicitly marked as non-pedestrian vehicular
    if (nonPed === "V") {
      skipped++;
      continue;
    }

    const segmentId = String(props.SegmentID ?? "").trim();
    const nodeFromId = String(props.NodeIDFrom ?? "").trim();
    const nodeToId = String(props.NodeIDTo ?? "").trim();
    const street = String(props.Street ?? "").trim();

    if (!segmentId || !nodeFromId || !nodeToId) {
      skipped++;
      continue;
    }

    // Extract geometry coordinates
    let coords: [number, number][];
    if (feature.geometry.type === "LineString") {
      coords = (feature.geometry.coordinates as number[][]).map(
        (c) => [c[0], c[1]] as [number, number],
      );
    } else if (feature.geometry.type === "MultiLineString") {
      // Flatten multi-linestring into single linestring
      coords = (feature.geometry.coordinates as number[][][])
        .flat()
        .map((c) => [c[0], c[1]] as [number, number]);
    } else {
      skipped++;
      continue;
    }

    if (coords.length < 2) {
      skipped++;
      continue;
    }

    // Register nodes
    const firstCoord = coords[0];
    const lastCoord = coords[coords.length - 1];

    if (!nodes[nodeFromId]) {
      nodes[nodeFromId] = { lng: firstCoord[0], lat: firstCoord[1] };
    }
    if (!nodes[nodeToId]) {
      nodes[nodeToId] = { lng: lastCoord[0], lat: lastCoord[1] };
    }

    // Compute length from SHAPE_Length or coordinates
    const shapeLengthRaw = props.SHAPE_Leng ?? props.SHAPE_Length ?? props.Shape_Length;
    let lengthFt: number;
    if (shapeLengthRaw && Number(shapeLengthRaw) > 0) {
      lengthFt = Number(shapeLengthRaw);
    } else {
      // Fallback: compute from coordinates
      lengthFt = computeLengthFt(coords);
    }

    if (lengthFt <= 0) {
      skipped++;
      continue;
    }

    // Get land use from PLUTO spatial index
    let landUseCode: string | null = null;
    if (plutoIndex) {
      landUseCode = lookupLandUse(plutoIndex, coords);
    }

    // Compute base score
    const trafDir = String(props.TrafDir ?? "").trim();
    const streetWidthMin = props.StreetWidth_Min != null ? Number(props.StreetWidth_Min) : null;
    const streetWidthMax = props.StreetWidth_Max != null ? Number(props.StreetWidth_Max) : null;
    const bikeLane = props.BikeLane != null ? String(props.BikeLane).trim() : null;

    const score =
      scorePedestrianPriority(featureTyp) +
      scoreStreetNarrowness(streetWidthMin, streetWidthMax) +
      scoreLowTraffic(trafDir) +
      scoreLandUse(landUseCode) +
      scoreBikeInfra(bikeLane);

    edges.push({
      id: segmentId,
      from: nodeFromId,
      to: nodeToId,
      street,
      lengthFt: Math.round(lengthFt),
      score,
      geometry: coords,
    });
  }

  console.log(`\nProcessed: ${edges.length} edges, ${Object.keys(nodes).length} nodes`);
  console.log(`Skipped: ${skipped} non-walkable/invalid segments`);

  // Score distribution
  const scoreRanges = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90];
  console.log("\nScore distribution:");
  for (let i = 0; i < scoreRanges.length; i++) {
    const lo = scoreRanges[i];
    const hi = scoreRanges[i + 1] ?? 91;
    const count = edges.filter((e) => e.score >= lo && e.score < hi).length;
    const bar = "█".repeat(Math.round(count / 50));
    console.log(`  ${String(lo).padStart(2)}–${String(hi - 1).padStart(2)}: ${String(count).padStart(5)} ${bar}`);
  }

  // ——— Output ———
  const output = { nodes, edges };
  const json = JSON.stringify(output);
  writeFileSync(OUTPUT_PATH, json);
  const sizeMB = (Buffer.byteLength(json) / 1024 / 1024).toFixed(1);
  console.log(`\nWrote ${OUTPUT_PATH} (${sizeMB} MB)`);
}

// ——— Helpers ———

/** Compute approximate length in feet from a coordinate array */
function computeLengthFt(coords: [number, number][]): number {
  let total = 0;
  for (let i = 1; i < coords.length; i++) {
    const [lng1, lat1] = coords[i - 1];
    const [lng2, lat2] = coords[i];
    // Quick approximation at NYC latitude (~40.75°)
    const dLat = (lat2 - lat1) * 364000; // ~364,000 ft per degree lat
    const dLng = (lng2 - lng1) * 277000; // ~277,000 ft per degree lng at 40.75°
    total += Math.sqrt(dLat * dLat + dLng * dLng);
  }
  return total;
}

// ——— MapPLUTO spatial index ———
// Grid-based: for each 0.0005° cell, store land use codes of lots whose
// bounding box overlaps that cell. ~165ft cells.

const PLUTO_GRID_RES = 0.0005;

function plutoCellKey(lng: number, lat: number): string {
  return `${Math.floor(lng / PLUTO_GRID_RES)},${Math.floor(lat / PLUTO_GRID_RES)}`;
}

function buildPlutoSpatialIndex(pluto: PlutoGeoJSON): Map<string, string[]> {
  const index = new Map<string, string[]>();

  for (const feature of pluto.features) {
    const landUse = feature.properties.LandUse;
    if (!landUse) continue;

    // Get bounding box of the lot geometry
    const bbox = getBBox(feature.geometry.coordinates as number[] | number[][] | number[][][] | number[][][][]);
    if (!bbox) continue;

    const [minLng, minLat, maxLng, maxLat] = bbox;
    const startCol = Math.floor(minLng / PLUTO_GRID_RES);
    const endCol = Math.floor(maxLng / PLUTO_GRID_RES);
    const startRow = Math.floor(minLat / PLUTO_GRID_RES);
    const endRow = Math.floor(maxLat / PLUTO_GRID_RES);

    for (let col = startCol; col <= endCol; col++) {
      for (let row = startRow; row <= endRow; row++) {
        const key = `${col},${row}`;
        let cell = index.get(key);
        if (!cell) {
          cell = [];
          index.set(key, cell);
        }
        cell.push(landUse);
      }
    }
  }

  return index;
}

function lookupLandUse(
  index: Map<string, string[]>,
  coords: [number, number][],
): string | null {
  // Sample the midpoint of the segment
  const midIdx = Math.floor(coords.length / 2);
  const [lng, lat] = coords[midIdx];

  // Collect land use codes from surrounding cells
  const codes: string[] = [];
  const col = Math.floor(lng / PLUTO_GRID_RES);
  const row = Math.floor(lat / PLUTO_GRID_RES);

  for (let dc = -1; dc <= 1; dc++) {
    for (let dr = -1; dr <= 1; dr++) {
      const key = `${col + dc},${row + dr}`;
      const cell = index.get(key);
      if (cell) codes.push(...cell);
    }
  }

  if (codes.length === 0) return null;

  // Return the most common land use code
  const counts = new Map<string, number>();
  for (const code of codes) {
    counts.set(code, (counts.get(code) ?? 0) + 1);
  }
  let bestCode = codes[0];
  let bestCount = 0;
  for (const [code, count] of counts) {
    if (count > bestCount) {
      bestCount = count;
      bestCode = code;
    }
  }
  return bestCode;
}

/** Get bounding box of any GeoJSON coordinate structure */
function getBBox(
  coords: number[] | number[][] | number[][][] | number[][][][],
): [number, number, number, number] | null {
  let minLng = Infinity,
    minLat = Infinity,
    maxLng = -Infinity,
    maxLat = -Infinity;
  let found = false;

  function walk(c: unknown) {
    if (!Array.isArray(c)) return;
    if (typeof c[0] === "number" && typeof c[1] === "number" && c.length >= 2) {
      // This is a coordinate [lng, lat]
      const lng = c[0] as number;
      const lat = c[1] as number;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      found = true;
    } else {
      for (const sub of c) walk(sub);
    }
  }

  walk(coords);
  return found ? [minLng, minLat, maxLng, maxLat] : null;
}

main();
