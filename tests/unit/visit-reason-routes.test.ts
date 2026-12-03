import { DrizzleQueryError, type SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import postgres from "postgres";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, PATCH } from "@/app/api/admin/visit-reasons/[id]/route";
import { POST } from "@/app/api/admin/visit-reasons/route";
import { visitReason } from "@/lib/db/schema/visit-reason";

const { getSession, transaction } = vi.hoisted(() => ({
  getSession: vi.fn(),
  transaction: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("@/lib/db", () => ({ db: { transaction } }));

const reasonId = "11111111-1111-4111-8111-111111111111";
const specialtyId = "22222222-2222-4222-8222-222222222222";
const reasonsUrl = "http://localhost/api/admin/visit-reasons";
const reasonUrl = `${reasonsUrl}/${reasonId}`;
const context = { params: Promise.resolve({ id: reasonId }) };

const select = vi.fn();
const returning = vi.fn();
const where = vi.fn<(condition: SQL) => { returning: typeof returning }>(() => ({
  returning,
}));
const insert = vi.fn(() => ({ values: () => ({ returning }) }));
const update = vi.fn(() => ({ set: () => ({ where }) }));
const deleteReason = vi.fn(() => ({ where }));

beforeEach(() => {
  vi.clearAllMocks();
  getSession.mockResolvedValue({ user: { id: "admin-user", role: "admin" } });
  select.mockReset();
  select.mockReturnValueOnce({
    from: () => ({
      where: () => ({ limit: async () => [{ role: "admin", banned: false }] }),
    }),
  });
  transaction.mockImplementation((run) =>
    run({ select, insert, update, delete: deleteReason })
  );
});

describe("Admin visit reason routes", () => {
  it.each(["POST", "PATCH"])(
    "returns a name field error for a duplicate %s",
    async (method) => {
      select.mockReturnValueOnce({
        from: () => ({
          where: () => ({ for: async () => [{ name: "General medicine" }] }),
        }),
      });
      if (method === "PATCH") {
        select.mockReturnValueOnce({
          from: () => ({
            where: () => ({
              for: async () => [{ id: reasonId, name: "Existing reason", specialtyId }],
            }),
          }),
        });
      }
      const name = "Follow-up";
      const databaseError = new postgres.PostgresError("Duplicate key value");
      databaseError.code = "23505";
      databaseError.constraint_name = "visit_reason_name_unique";
      returning.mockRejectedValueOnce(
        new DrizzleQueryError("visit_reason write", [name], databaseError)
      );

      const request = new Request(method === "POST" ? reasonsUrl : reasonUrl, {
        method,
        body: JSON.stringify({ name, specialtyId }),
      });
      const response =
        method === "POST" ? await POST(request) : await PATCH(request, context);

      const error = "A visit reason with this name already exists.";
      expect(response.status).toBe(409);
      await expect(response.json()).resolves.toEqual({
        error,
        details: { name: [error] },
      });
    }
  );

  it("deletes the selected reason and returns an empty 204 response", async () => {
    returning.mockResolvedValueOnce([{ id: reasonId }]);

    const response = await DELETE(new Request(reasonUrl, { method: "DELETE" }), context);

    expect(response.status).toBe(204);
    await expect(response.text()).resolves.toBe("");
    expect(deleteReason).toHaveBeenCalledWith(visitReason);
    const condition = new PgDialect().sqlToQuery(where.mock.calls[0][0]);
    expect(condition).toMatchObject({
      sql: '"visit_reason"."id" = $1',
      params: [reasonId],
    });
  });
});
