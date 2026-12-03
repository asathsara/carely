import { beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { betterAuth } from "better-auth";
import { hashPassword } from "better-auth/crypto";
import { admin } from "better-auth/plugins";

const state = vi.hoisted(() => ({
  store: { user: [], session: [], account: [], verification: [] } as Record<
    string,
    Record<string, unknown>[]
  >,
  audits: [] as Record<string, unknown>[],
  failAudit: false,
}));
vi.mock("better-auth/adapters/drizzle", async () => {
  const { memoryAdapter } = await import("better-auth/adapters/memory");
  return { drizzleAdapter: () => memoryAdapter(state.store) };
});
vi.mock("@/lib/db", async () => {
  type Condition = Parameters<PgDialect["sqlToQuery"]>[0];
  const dialect = new PgDialect();
  const matchingUsers = (condition: Condition) => {
    const [id, role] = dialect.sqlToQuery(condition).params;
    return state.store.user.filter(
      (row) => row.id === id && (!role || row.role === role)
    );
  };
  const { user } = await import("@/lib/db/schema/auth");
  const tx = {
    select: () => ({
      from: (table: unknown) => ({
        where: (condition: Condition) => {
          const rows =
            table === user
              ? matchingUsers(condition).map((row) => ({ ...row }))
              : state.store.session.filter(
                  (row) => row.token === dialect.sqlToQuery(condition).params[0]
                );
          return { limit: async () => rows, for: async () => rows };
        },
      }),
    }),
    update: () => ({
      set: (changes: Record<string, unknown>) => ({
        where: async (condition: Condition) => {
          matchingUsers(condition).forEach((row) => Object.assign(row, changes));
        },
      }),
    }),
    delete: () => ({
      where: async (condition: Condition) => {
        const {
          sql,
          params: [id],
        } = dialect.sqlToQuery(condition);
        const field = sql.includes('"user_id"') ? "userId" : "id";
        state.store.session = state.store.session.filter((row) => row[field] !== id);
      },
    }),
    insert: () => ({
      values: (event: Record<string, unknown>) => ({
        returning: async () => {
          if (state.failAudit) throw new Error("Audit unavailable");
          state.audits.push(event);
          return [{ id: "audit", ...event }];
        },
      }),
    }),
  };
  return {
    db: {
      transaction: async (callback: (tx: unknown) => Promise<unknown>) => {
        const snapshot = structuredClone(state.store);
        const audits = [...state.audits];
        try {
          return await callback(tx);
        } catch (error) {
          for (const key of Object.keys(snapshot)) state.store[key] = snapshot[key];
          state.audits = audits;
          throw error;
        }
      },
    },
  };
});
import { auditedAuthAdapter, authAuditHooks } from "@/lib/services/auth-audit";
import { togglePatientAccountStatus } from "@/lib/services/patient-accounts";

let auth: Pick<ReturnType<typeof betterAuth>, "handler">;
const secret = "auth-audit-test-secret-at-least-32-characters";
const password = "Test-password-123!";
beforeEach(async () => {
  for (const key of Object.keys(state.store)) state.store[key] = [];
  state.audits = [];
  state.failAudit = false;
  state.store.user.push({
    id: "patient-1",
    name: "Private Name",
    email: "private@example.test",
    emailVerified: true,
    role: "patient",
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  state.store.account.push({
    id: "credential-1",
    userId: "patient-1",
    accountId: "patient-1",
    providerId: "credential",
    password: await hashPassword(password),
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  auth = betterAuth({
    baseURL: "http://localhost:3000",
    secret,
    database: auditedAuthAdapter,
    hooks: authAuditHooks,
    emailAndPassword: { enabled: true, requireEmailVerification: true },
    plugins: [admin({ defaultRole: "patient" })],
    logger: { disabled: true },
    advanced: { disableOriginCheck: false, disableCSRFCheck: false },
  });
});

describe("Patient account status with Better Auth", () => {
  const actor = { userId: "hospital-admin", role: "admin" };

  beforeEach(() => {
    state.store.user.push({ id: actor.userId, role: actor.role, banned: false });
  });

  it("revokes every existing session, blocks sign-in, and preserves email verification", async () => {
    const oldSession = cookie(await signIn());
    await signIn();
    expect(state.store.session).toHaveLength(2);
    const patient = state.store.user[0];
    patient.banExpires = new Date("2021-01-01T00:00:00Z");

    await togglePatientAccountStatus("patient-1", false, actor);
    await togglePatientAccountStatus("patient-1", false, actor);
    expect(patient).toMatchObject({ banned: true, banExpires: null });
    expect(state.store.session).toHaveLength(0);
    const session = await auth.handler(
      new Request("http://localhost:3000/api/auth/get-session", {
        headers: { Cookie: oldSession },
      })
    );
    expect(await session.json()).toBeNull();
    expect((await signIn()).status).toBe(403);

    patient.emailVerified = false;
    await togglePatientAccountStatus("patient-1", true, actor);
    expect(patient).toMatchObject({ banned: false, emailVerified: false });
    expect((await signIn()).status).toBe(403);
    patient.emailVerified = true;
    expect((await signIn()).status).toBe(200);

    expect(state.audits.filter((event) => event.entityType === "user")).toEqual(
      ["patient_account.disabled", "patient_account.enabled"].map((action) => ({
        action,
        entityType: "user",
        entityId: "patient-1",
        userId: actor.userId,
        metadata: { changedFields: ["active"] },
      }))
    );
  });

  it("rolls back the status change and session revocation when the audit fails", async () => {
    await signIn();
    state.failAudit = true;
    await expect(togglePatientAccountStatus("patient-1", false, actor)).rejects.toThrow(
      "Audit unavailable"
    );
    expect(state.store.user[0].banned).toBeFalsy();
    expect(state.store.session).toHaveLength(1);
  });

  it("rejects a staff target without mutating or auditing it", async () => {
    const staff = { id: "doctor-1", role: "doctor", banned: false };
    state.store.user.push(staff);
    await expect(
      togglePatientAccountStatus(staff.id, false, actor)
    ).rejects.toMatchObject({ statusCode: 404 });
    expect(staff.banned).toBe(false);
    expect(state.audits).toHaveLength(0);
  });
});

async function signIn(attempt = password) {
  return auth.handler(
    new Request("http://localhost:3000/api/auth/sign-in/email", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
      body: JSON.stringify({ email: "private@example.test", password: attempt }),
    })
  );
}
function cookie(response: Response) {
  return response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
}
async function signOut(headers: Record<string, string> = {}) {
  return auth.handler(
    new Request("http://localhost:3000/api/auth/sign-out", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:3000",
        ...headers,
      },
      body: "{}",
    })
  );
}

describe("Authentication audit with real Better Auth endpoints", () => {
  it("records a successful sign-in with a session id and no credentials", async () => {
    expect((await signIn()).status).toBe(200);
    expect(state.audits).toEqual([
      expect.objectContaining({
        action: "auth.sign_in",
        userId: "patient-1",
        entityId: state.store.session[0].id,
        metadata: {},
      }),
    ]);
    expect(JSON.stringify(state.audits)).not.toMatch(/private|password|token/i);
  });
  it("records failed credentials anonymously without saving the supplied email", async () => {
    expect((await signIn("wrong-password")).status).toBe(401);
    expect(state.store.session).toHaveLength(0);
    expect(state.audits).toEqual([
      expect.objectContaining({
        action: "auth.sign_in_failed",
        userId: null,
        entityId: "unknown",
        metadata: {},
      }),
    ]);
  });
  it("revokes and audits a signed-in session once even when sign-out is retried", async () => {
    const signedIn = await signIn();
    const headers = { Cookie: cookie(signedIn) };
    expect((await signOut(headers)).status).toBe(200);
    expect((await signOut(headers)).status).toBe(200);
    expect(state.store.session).toHaveLength(0);
    expect(state.audits.map((event) => event.action)).toEqual([
      "auth.sign_in",
      "auth.sign_out",
    ]);
  });
  it("rolls back a new session when its audit cannot be saved", async () => {
    state.failAudit = true;
    expect((await signIn()).status).toBe(500);
    expect(state.store.session).toHaveLength(0);
    expect(state.audits).toHaveLength(0);
  });
});
