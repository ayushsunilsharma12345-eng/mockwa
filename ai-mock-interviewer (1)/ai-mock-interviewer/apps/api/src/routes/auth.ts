import { Elysia, t } from "elysia";
import { eq } from "drizzle-orm";
import { db, schema } from "../db/client.ts";
import { authPlugin } from "../auth/rbac.ts";

const creds = t.Object({ email: t.String({ format: "email" }), password: t.String({ minLength: 8, maxLength: 200 }) });

export const authRoutes = new Elysia({ prefix: "/auth" })
  .use(authPlugin)
  .post(
    "/register",
    async ({ body, jwt, status }) => {
      const email = body.email.trim().toLowerCase();
      if (await db.query.users.findFirst({ where: eq(schema.users.email, email) })) return status(409, { error: "Email already registered" });
      const [u] = await db.insert(schema.users).values({ email, passwordHash: await Bun.password.hash(body.password) }).returning();
      return { token: await jwt.sign({ sub: u.id, role: u.role }), user: { id: u.id, email: u.email, role: u.role } };
    },
    { body: creds },
  )
  .post(
    "/login",
    async ({ body, jwt, status }) => {
      const u = await db.query.users.findFirst({ where: eq(schema.users.email, body.email.trim().toLowerCase()) });
      if (!u || !(await Bun.password.verify(body.password, u.passwordHash))) return status(401, { error: "Invalid credentials" });
      return { token: await jwt.sign({ sub: u.id, role: u.role }), user: { id: u.id, email: u.email, role: u.role } };
    },
    { body: t.Object({ email: t.String(), password: t.String() }) },
  )
  .get("/me", async ({ user, status }) => {
    if (!user) return status(401, { error: "Authentication required" });
    const u = await db.query.users.findFirst({ where: eq(schema.users.id, user.id) });
    return { user: { id: user.id, role: user.role, email: u?.email ?? null } };
  });
