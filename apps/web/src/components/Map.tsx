import { useEffect, useRef } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";

mapboxgl.accessToken = import.meta.env.VITE_MAPBOX_TOKEN;

interface MapProps {
  onMapClick: (lng: number, lat: number) => void;
  mapRef: React.MutableRefObject<mapboxgl.Map | null>;
}

export function Map({ onMapClick, mapRef }: MapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  // Stable ref so the map effect doesn't re-run when the callback changes
  const onMapClickRef = useRef(onMapClick);
  onMapClickRef.current = onMapClick;

  useEffect(() => {
    if (!containerRef.current) return;

    console.log("[Map] token:", mapboxgl.accessToken ? "set" : "MISSING");
    console.log("[Map] container size:", containerRef.current.offsetWidth, "x", containerRef.current.offsetHeight);

    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: "mapbox://styles/mapbox/light-v11",
      center: [-73.9851, 40.748],
      zoom: 13,
    });

    map.addControl(new mapboxgl.NavigationControl(), "bottom-right");
    map.addControl(
      new mapboxgl.GeolocateControl({
        positionOptions: { enableHighAccuracy: true },
        trackUserLocation: true,
      }),
      "bottom-right",
    );

    map.on("click", (e) => {
      onMapClickRef.current(e.lngLat.lng, e.lngLat.lat);
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={containerRef} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />;
}
