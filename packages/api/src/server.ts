import { Hono } from "hono";
import { cors } from "hono/cors";
import { trpcServer } from "@hono/trpc-server";
import { router } from "./router.js";
import { routesRouter } from "./routers/routes.js";
import type { AppContext } from "./context.js";

export const appRouter = router({
  routes: routesRouter,
});

export type AppRouter = typeof appRouter;

export function createApp(ctx: AppContext) {
  const app = new Hono();

  app.use(
    "*",
    cors({
      origin: ["http://localhost:5173", "https://d-townsend-4mqf.tailfa0380.ts.net"],
      credentials: true,
      allowHeaders: ["Content-Type"],
      allowMethods: ["GET", "POST", "OPTIONS"],
    }),
  );

  // tRPC routes
  app.use(
    "/trpc/*",
    trpcServer({
      router: appRouter,
      createContext: (_opts, c) => ({
        ...ctx,
        headers: c.req.raw.headers,
      }),
    }),
  );

  // Health check
  app.get("/health", (c) =>
    c.json({
      status: "ok",
      graph: {
        nodes: Object.keys(ctx.graph.nodes).length,
        edges: ctx.graph.edges.length,
      },
    }),
  );

  return app;
}
