import { Elysia } from "elysia";
import { jwt } from "@elysiajs/jwt";
import { config } from "../config.ts";

export type Role = "user" | "admin";
export interface AuthUser {
  id: string;
  role: Role;
}

/** Adds `jwt` (sign/verify) and `user` (null when unauthenticated) to every route. */
export const authPlugin = new Elysia({ name: "auth" })
  .use(jwt({ name: "jwt", secret: config.jwtSecret, exp: "7d" }))
  .derive({ as: "global" }, async ({ jwt, headers }) => {
    const header = headers["authorization"];
    const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;
    if (!token) return { user: null as AuthUser | null };
    const payload = await jwt.verify(token);
    if (!payload || !payload.sub) return { user: null as AuthUser | null };
    return { user: { id: String(payload.sub), role: (payload.role as Role) ?? "user" } as AuthUser | null };
  });

export const requireRole = (...roles: Role[]) =>
  new Elysia({ name: `require-${roles.join("-")}` }).onBeforeHandle({ as: "scoped" }, (ctx) => {
    const { user, status } = ctx as unknown as { user: AuthUser | null; status: (code: number, body: unknown) => unknown };
    if (!user) return status(401, { error: "Authentication required" });
    if (!roles.includes(user.role)) return status(403, { error: "Insufficient role" });
  });
