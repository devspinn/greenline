import { createTRPCContext } from "@trpc/tanstack-react-query";
import type { AppRouter } from "@greenline/api/server";

export const { TRPCProvider, useTRPC, useTRPCClient } =
  createTRPCContext<AppRouter>();
