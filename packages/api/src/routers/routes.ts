import { z } from "zod";
import { router, publicProcedure } from "../router.js";
import { findRoute, generateCircularRoute } from "@greenline/routing-engine";

export const routesRouter = router({
  /** Point-to-point scenic route */
  generate: publicProcedure
    .input(
      z.object({
        startLng: z.number(),
        startLat: z.number(),
        endLng: z.number(),
        endLat: z.number(),
        scenicWeight: z.number().min(0).max(1).default(0.5),
      }),
    )
    .mutation(({ input, ctx }) => {
      const startNode = ctx.spatialIndex.findNearest(
        input.startLng,
        input.startLat,
      );
      const endNode = ctx.spatialIndex.findNearest(
        input.endLng,
        input.endLat,
      );

      if (!startNode || !endNode) {
        return { error: "Could not find nearby street nodes" as const, route: null };
      }

      const route = findRoute(
        ctx.graph,
        startNode.id,
        endNode.id,
        input.scenicWeight,
      );

      if (!route) {
        return { error: "No route found" as const, route: null };
      }

      return {
        error: null,
        route: {
          totalDistanceFt: route.totalDistanceFt,
          totalDistanceMi: route.totalDistanceMi,
          estimatedMinutes: route.estimatedMinutes,
          averageScore: route.averageScore,
          geometry: route.geometry,
          segmentFeatures: route.segmentFeatures,
        },
      };
    }),

  /** Circular walk for a given duration */
  circular: publicProcedure
    .input(
      z.object({
        startLng: z.number(),
        startLat: z.number(),
        durationMinutes: z.number().min(5).max(180),
        scenicWeight: z.number().min(0).max(1).default(0.5),
      }),
    )
    .mutation(({ input, ctx }) => {
      const startNode = ctx.spatialIndex.findNearest(
        input.startLng,
        input.startLat,
      );

      if (!startNode) {
        return { error: "Could not find nearby street node" as const, route: null };
      }

      const route = generateCircularRoute(
        ctx.graph,
        startNode.id,
        input.durationMinutes,
        input.scenicWeight,
      );

      if (!route) {
        return { error: "Could not generate circular route" as const, route: null };
      }

      return {
        error: null,
        route: {
          totalDistanceFt: route.totalDistanceFt,
          totalDistanceMi: route.totalDistanceMi,
          estimatedMinutes: route.estimatedMinutes,
          averageScore: route.averageScore,
          geometry: route.geometry,
          segmentFeatures: route.segmentFeatures,
        },
      };
    }),
});
