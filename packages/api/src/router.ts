import { initTRPC } from "@trpc/server";
import superjson from "superjson";
import type { AppContext } from "./context.js";

export interface TRPCContext extends AppContext {
  headers: Headers;
}

const t = initTRPC.context<TRPCContext>().create({
  transformer: superjson,
});

export const router = t.router;
export const publicProcedure = t.procedure;
