/**
 * Scoring system for street segments.
 *
 * Base score (0–90) is pre-baked at build time by process-lion.ts.
 * This module defines the scoring constants and provides runtime
 * score adjustment (curated multipliers).
 */

/** Maximum possible base score */
export const MAX_SCORE = 90;

/** Scenic factor — how much the algorithm penalizes low-scored streets */
export const SCENIC_FACTOR = 3;

/**
 * Scoring breakdown (computed at build time by process-lion.ts):
 *
 * | Factor              | Max | Source          | Logic                                            |
 * |---------------------|-----|----------------|--------------------------------------------------|
 * | Pedestrian Priority | 30  | FeatureTyp     | '9' (ped/plaza) or '6' (path) = 30, else 0      |
 * | Street Narrowness   | 15  | StreetWidth    | ≤30ft = 15, 31–50ft = 7, >50ft = 0              |
 * | Low Traffic         | 15  | TrafDir        | One-way (A/W) = 15, Two-way (T) = 0             |
 * | Land Use Vibe       | 20  | MapPLUTO       | Mixed-use (04)/open space (09) = 20, res = 10   |
 * | Bike Infrastructure | 10  | BikeLane       | Protected (1) = 10, Striped (2) = 5, else 0     |
 */

/** Compute pedestrian priority score from LION FeatureTyp */
export function scorePedestrianPriority(featureTyp: string): number {
  const typ = featureTyp.trim();
  if (typ === "9" || typ === "6") return 30;
  return 0;
}

/** Compute street narrowness score from LION StreetWidth */
export function scoreStreetNarrowness(
  streetWidthMin: number | null,
  streetWidthMax: number | null,
): number {
  const width = streetWidthMin ?? streetWidthMax ?? 60;
  if (width <= 30) return 15;
  if (width <= 50) return 7;
  return 0;
}

/** Compute low traffic score from LION TrafDir */
export function scoreLowTraffic(trafDir: string): number {
  const dir = trafDir.trim();
  // One-way streets (A = against, W = with) have less traffic chaos
  if (dir === "A" || dir === "W") return 15;
  return 0;
}

/** Compute land use vibe score from MapPLUTO LandUse code */
export function scoreLandUse(landUseCode: string | null): number {
  if (!landUseCode) return 5; // unknown = modest default
  const code = landUseCode.trim();
  // Mixed residential/commercial or open space
  if (code === "04" || code === "09") return 20;
  // Residential
  if (code === "01" || code === "02" || code === "03") return 10;
  // Industrial or parking
  if (code === "06" || code === "10" || code === "11") return 0;
  return 5;
}

/** Compute bike infrastructure score from LION BikeLane */
export function scoreBikeInfra(bikeLane: string | null): number {
  if (!bikeLane) return 0;
  const lane = bikeLane.trim();
  if (lane === "1") return 10; // protected
  if (lane === "2") return 5; // striped
  return 0;
}

/** Compute total base score for a segment (0–90) */
export function computeBaseScore(props: {
  featureTyp: string;
  streetWidthMin: number | null;
  streetWidthMax: number | null;
  trafDir: string;
  landUseCode: string | null;
  bikeLane: string | null;
}): number {
  return (
    scorePedestrianPriority(props.featureTyp) +
    scoreStreetNarrowness(props.streetWidthMin, props.streetWidthMax) +
    scoreLowTraffic(props.trafDir) +
    scoreLandUse(props.landUseCode) +
    scoreBikeInfra(props.bikeLane)
  );
}

/**
 * Compute edge cost for pathfinding.
 * cost = lengthFt * (1 + (1 - normalizedScore) * scenicWeight * SCENIC_FACTOR)
 *
 * With SCENIC_FACTOR=3 and scenicWeight=1, the algorithm walks up to
 * 4x farther to use a perfect street over a zero-scored one.
 */
export function edgeCost(
  lengthFt: number,
  score: number,
  scenicWeight: number,
): number {
  const normalizedScore = Math.min(score / MAX_SCORE, 1);
  return lengthFt * (1 + (1 - normalizedScore) * scenicWeight * SCENIC_FACTOR);
}
