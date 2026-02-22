import { createFileRoute } from "@tanstack/react-router";
import { useState, useRef, useCallback } from "react";
import mapboxgl from "mapbox-gl";
import { Map } from "~/components/Map";
import { RouteLayer } from "~/components/RouteLayer";
import { SearchPanel } from "~/components/SearchPanel";
import { RouteCard } from "~/components/RouteCard";
import { useTRPCClient } from "~/lib/trpc";

export const Route = createFileRoute("/")({
  component: HomePage,
});

interface RouteData {
  totalDistanceMi: number;
  estimatedMinutes: number;
  averageScore: number;
  geometry: GeoJSON.Feature<GeoJSON.LineString>;
  segmentFeatures: GeoJSON.Feature<GeoJSON.LineString>[];
}

function HomePage() {
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<mapboxgl.Marker[]>([]);
  const trpc = useTRPCClient();

  const [startPoint, setStartPoint] = useState<{ lng: number; lat: number } | null>(null);
  const [endPoint, setEndPoint] = useState<{ lng: number; lat: number } | null>(null);
  const [routeData, setRouteData] = useState<RouteData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clearMarkers = useCallback(() => {
    for (const m of markersRef.current) m.remove();
    markersRef.current = [];
  }, []);

  const addMarker = useCallback(
    (lng: number, lat: number, color: string) => {
      if (!mapRef.current) return;
      const marker = new mapboxgl.Marker({ color })
        .setLngLat([lng, lat])
        .addTo(mapRef.current);
      markersRef.current.push(marker);
    },
    [],
  );

  const handleMapClick = useCallback(
    (lng: number, lat: number) => {
      if (!startPoint) {
        setStartPoint({ lng, lat });
        addMarker(lng, lat, "#22c55e");
      } else if (!endPoint) {
        setEndPoint({ lng, lat });
        addMarker(lng, lat, "#ef4444");
      }
    },
    [startPoint, endPoint, addMarker],
  );

  const handleClear = useCallback(() => {
    setStartPoint(null);
    setEndPoint(null);
    setRouteData(null);
    setError(null);
    clearMarkers();
  }, [clearMarkers]);

  const handleGenerateRoute = useCallback(
    async (
      mode: "point-to-point" | "circular",
      options: { durationMinutes?: number; scenicWeight: number },
    ) => {
      if (!startPoint) return;
      setIsLoading(true);
      setError(null);

      try {
        if (mode === "point-to-point") {
          if (!endPoint) return;
          const result = await trpc.routes.generate.mutate({
            startLng: startPoint.lng,
            startLat: startPoint.lat,
            endLng: endPoint.lng,
            endLat: endPoint.lat,
            scenicWeight: options.scenicWeight,
          });
          if (result.error) {
            setError(result.error);
          } else if (result.route) {
            setRouteData(result.route as RouteData);
            fitMapToRoute(result.route.geometry as GeoJSON.Feature<GeoJSON.LineString>);
          }
        } else {
          const result = await trpc.routes.circular.mutate({
            startLng: startPoint.lng,
            startLat: startPoint.lat,
            durationMinutes: options.durationMinutes ?? 30,
            scenicWeight: options.scenicWeight,
          });
          if (result.error) {
            setError(result.error);
          } else if (result.route) {
            setRouteData(result.route as RouteData);
            fitMapToRoute(result.route.geometry as GeoJSON.Feature<GeoJSON.LineString>);
          }
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to generate route");
      } finally {
        setIsLoading(false);
      }
    },
    [startPoint, endPoint, trpc],
  );

  const fitMapToRoute = (geometry: GeoJSON.Feature<GeoJSON.LineString>) => {
    if (!mapRef.current) return;
    const coords = geometry.geometry.coordinates as [number, number][];
    if (coords.length === 0) return;

    const bounds = new mapboxgl.LngLatBounds(coords[0], coords[0]);
    for (const coord of coords) {
      bounds.extend(coord);
    }
    mapRef.current.fitBounds(bounds, { padding: 80, duration: 1000 });
  };

  return (
    <div style={{ position: "relative", height: "100vh", width: "100vw" }}>
      <Map onMapClick={handleMapClick} mapRef={mapRef} />
      <RouteLayer
        map={mapRef.current}
        segmentFeatures={routeData?.segmentFeatures ?? null}
      />

      {/* Overlay panel */}
      <div className="absolute left-4 top-4 z-10 w-72 space-y-3">
        <SearchPanel
          startPoint={startPoint}
          endPoint={endPoint}
          onGenerateRoute={handleGenerateRoute}
          onClear={handleClear}
          isLoading={isLoading}
        />

        {error && (
          <div className="rounded-xl bg-red-50 p-3 text-sm text-red-600">
            {error}
          </div>
        )}

        {routeData && (
          <RouteCard
            totalDistanceMi={routeData.totalDistanceMi}
            estimatedMinutes={routeData.estimatedMinutes}
            averageScore={routeData.averageScore}
            onClear={handleClear}
          />
        )}
      </div>
    </div>
  );
}
