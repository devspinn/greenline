import { useEffect } from "react";
import type mapboxgl from "mapbox-gl";

interface RouteLayerProps {
  map: mapboxgl.Map | null;
  segmentFeatures: GeoJSON.Feature<GeoJSON.LineString>[] | null;
}

const SOURCE_ID = "greenline-route-segments";
const LAYER_ID = "greenline-route-line";

export function RouteLayer({ map, segmentFeatures }: RouteLayerProps) {
  useEffect(() => {
    if (!map || !segmentFeatures) return;

    // Wait for map style to be loaded
    const addLayers = () => {
      // Clean up existing
      if (map.getLayer(LAYER_ID)) map.removeLayer(LAYER_ID);
      if (map.getSource(SOURCE_ID)) map.removeSource(SOURCE_ID);

      const geojson: GeoJSON.FeatureCollection<GeoJSON.LineString> = {
        type: "FeatureCollection",
        features: segmentFeatures,
      };

      map.addSource(SOURCE_ID, { type: "geojson", data: geojson });

      map.addLayer({
        id: LAYER_ID,
        type: "line",
        source: SOURCE_ID,
        layout: {
          "line-join": "round",
          "line-cap": "round",
        },
        paint: {
          // Color by normalized score: red (0) → yellow (0.5) → green (1)
          "line-color": [
            "interpolate",
            ["linear"],
            ["get", "normalizedScore"],
            0,
            "#ef4444", // red
            0.3,
            "#f97316", // orange
            0.5,
            "#eab308", // yellow
            0.7,
            "#84cc16", // lime
            1,
            "#22c55e", // green
          ],
          "line-width": ["interpolate", ["linear"], ["zoom"], 11, 3, 15, 6],
          "line-opacity": 0.85,
        },
      });
    };

    if (map.isStyleLoaded()) {
      addLayers();
    } else {
      map.on("style.load", addLayers);
    }

    return () => {
      if (map.getLayer(LAYER_ID)) map.removeLayer(LAYER_ID);
      if (map.getSource(SOURCE_ID)) map.removeSource(SOURCE_ID);
    };
  }, [map, segmentFeatures]);

  return null;
}
