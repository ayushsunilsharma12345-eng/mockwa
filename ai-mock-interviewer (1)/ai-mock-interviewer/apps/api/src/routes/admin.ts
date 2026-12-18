import { Elysia } from "elysia";
import { authPlugin, requireRole } from "../auth/rbac.ts";
import { adminStats } from "../services/stats.ts";

export const adminRoutes = new Elysia({ prefix: "/admin" })
  .use(authPlugin)
  .use(requireRole("admin"))
  .get("/stats", () => adminStats());
