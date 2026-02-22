interface RouteCardProps {
  totalDistanceMi: number;
  estimatedMinutes: number;
  averageScore: number;
  onClear: () => void;
}

export function RouteCard({
  totalDistanceMi,
  estimatedMinutes,
  averageScore,
}: RouteCardProps) {
  const scoreColor =
    averageScore >= 50
      ? "text-green-600"
      : averageScore >= 30
        ? "text-yellow-600"
        : "text-red-600";

  return (
    <div className="rounded-xl bg-white p-4 shadow-lg">
      <div className="mb-2 text-sm font-medium text-gray-500">Route</div>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <div className="text-2xl font-bold">{totalDistanceMi}</div>
          <div className="text-xs text-gray-500">miles</div>
        </div>
        <div>
          <div className="text-2xl font-bold">{estimatedMinutes}</div>
          <div className="text-xs text-gray-500">minutes</div>
        </div>
        <div>
          <div className={`text-2xl font-bold ${scoreColor}`}>
            {averageScore}
          </div>
          <div className="text-xs text-gray-500">scenic / 90</div>
        </div>
      </div>
    </div>
  );
}
