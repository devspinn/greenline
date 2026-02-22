import { useState } from "react";

type RouteMode = "point-to-point" | "circular";

interface SearchPanelProps {
  startPoint: { lng: number; lat: number } | null;
  endPoint: { lng: number; lat: number } | null;
  onGenerateRoute: (mode: RouteMode, options: { durationMinutes?: number; scenicWeight: number }) => void;
  onClear: () => void;
  isLoading: boolean;
}

export function SearchPanel({
  startPoint,
  endPoint,
  onGenerateRoute,
  onClear,
  isLoading,
}: SearchPanelProps) {
  const [mode, setMode] = useState<RouteMode>("point-to-point");
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [scenicWeight, setScenicWeight] = useState(0.5);

  const canGenerate =
    mode === "circular"
      ? startPoint !== null
      : startPoint !== null && endPoint !== null;

  return (
    <div className="flex flex-col gap-3 rounded-xl bg-white p-4 shadow-lg">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold text-gray-900">Greenline</h1>
        {startPoint && (
          <button
            onClick={onClear}
            className="text-sm text-gray-400 hover:text-gray-600"
          >
            Clear
          </button>
        )}
      </div>

      {/* Mode selector */}
      <div className="flex gap-1 rounded-lg bg-gray-100 p-1">
        <button
          onClick={() => setMode("point-to-point")}
          className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
            mode === "point-to-point"
              ? "bg-white text-gray-900 shadow-sm"
              : "text-gray-500"
          }`}
        >
          A → B
        </button>
        <button
          onClick={() => setMode("circular")}
          className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
            mode === "circular"
              ? "bg-white text-gray-900 shadow-sm"
              : "text-gray-500"
          }`}
        >
          Loop
        </button>
      </div>

      {/* Status */}
      <div className="space-y-1 text-sm">
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${startPoint ? "bg-green-500" : "bg-gray-300"}`} />
          <span className="text-gray-600">
            {startPoint
              ? `Start: ${startPoint.lat.toFixed(4)}, ${startPoint.lng.toFixed(4)}`
              : "Click map to set start"}
          </span>
        </div>
        {mode === "point-to-point" && (
          <div className="flex items-center gap-2">
            <span className={`h-2 w-2 rounded-full ${endPoint ? "bg-red-500" : "bg-gray-300"}`} />
            <span className="text-gray-600">
              {endPoint
                ? `End: ${endPoint.lat.toFixed(4)}, ${endPoint.lng.toFixed(4)}`
                : "Click map to set destination"}
            </span>
          </div>
        )}
      </div>

      {/* Duration (circular mode) */}
      {mode === "circular" && (
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-500">
            Duration: {durationMinutes} min
          </label>
          <input
            type="range"
            min={10}
            max={120}
            step={5}
            value={durationMinutes}
            onChange={(e) => setDurationMinutes(Number(e.target.value))}
            className="w-full"
          />
        </div>
      )}

      {/* Scenic weight */}
      <div>
        <label className="mb-1 block text-xs font-medium text-gray-500">
          Scenic preference: {scenicWeight < 0.3 ? "Fast" : scenicWeight > 0.7 ? "Very scenic" : "Balanced"}
        </label>
        <input
          type="range"
          min={0}
          max={1}
          step={0.1}
          value={scenicWeight}
          onChange={(e) => setScenicWeight(Number(e.target.value))}
          className="w-full"
        />
      </div>

      {/* Generate button */}
      <button
        disabled={!canGenerate || isLoading}
        onClick={() =>
          onGenerateRoute(mode, {
            durationMinutes: mode === "circular" ? durationMinutes : undefined,
            scenicWeight,
          })
        }
        className="rounded-lg bg-green-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-green-700 disabled:bg-gray-300 disabled:text-gray-500"
      >
        {isLoading ? "Finding route..." : "Find route"}
      </button>
    </div>
  );
}
