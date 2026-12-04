import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ select: vi.fn(), transaction: vi.fn() }));
vi.mock("@/lib/db", () => ({ db }));

import { auditLog } from "@/lib/db/schema/audit-log";
import { doctor } from "@/lib/db/schema/doctor";
import { doctorAvailability } from "@/lib/db/schema/doctor-availability";
import {
  addAvailabilityException,
  getDoctorAvailability,
  removeAvailabilityException,
  saveDoctorAvailability,
} from "@/lib/services/availability";

const admin = { userId: "admin-user", role: "admin" };
const staffDoctor = { userId: "doctor-user", role: "doctor" };
const profile = { id: "doctor-profile", isActive: true, banned: false, role: "doctor" };
const session = {
  dayOfWeek: 1,
  sessionNo: 0,
  startTime: "09:00",
  endTime: "12:00",
  isActive: true,
  maxPatients: 10,
};
const stored = { ...session, id: "availability-id", doctorId: profile.id };
const input = { sessions: [session] };

function mockSelect(rows: unknown[][]) {
  const where = vi.fn<(condition: SQL) => void>();
  const lock = vi.fn();
  const select = vi.fn(() => {
    const query = Object.assign(Promise.resolve(rows.shift() ?? []), {
      from: () => query,
      innerJoin: () => query,
      where(condition: SQL) {
        where(condition);
        return query;
      },
      limit: () => query,
      orderBy: () => query,
      for(...args: unknown[]) {
        lock(...args);
        return query;
      },
    });
    return query;
  });
  return { select, where, lock };
}

function mockSave(rows: unknown[][]) {
  const selection = mockSelect(rows);
  const upsert = vi.fn().mockResolvedValue(undefined);
  const insertAudit = vi.fn().mockResolvedValue([]);
  const values = vi.fn(() => ({ onConflictDoUpdate: upsert, returning: insertAudit }));
  const insert = vi.fn(() => ({ values }));
  db.transaction.mockImplementation(async (run) =>
    run({ select: selection.select, insert })
  );
  return { ...selection, upsert, insertAudit, insert, values };
}

beforeEach(() => vi.resetAllMocks());

describe("Blocked dates", () => {
  it("rejects a block when non-cancelled appointments exist under the doctor lock", async () => {
    const { where, lock, insert } = mockSave([
      [{ id: staffDoctor.userId }],
      [profile],
      [{ count: 3 }],
    ]);
    const date = "2099-12-08";

    await expect(
      addAvailabilityException(staffDoctor, staffDoctor.userId, date)
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "DATE_HAS_BOOKINGS",
      count: 3,
      message: "3 appointments exist on this date. Cancel them first.",
    });
    expect(lock.mock.calls).toEqual([["update"], ["update", { of: doctor }]]);
    const query = new PgDialect().sqlToQuery(where.mock.calls[2][0]);
    expect(query.params).toEqual([profile.id, date, "cancelled"]);
    expect(insert).not.toHaveBeenCalled();
  });

  it("checks only the chosen session and unattributed legacy bookings for a session block", async () => {
    const { where, insert } = mockSave([
      [{ id: staffDoctor.userId }],
      [profile],
      [stored],
      [{ count: 1 }],
    ]);
    const date = "2099-12-08";

    await expect(
      addAvailabilityException(
        staffDoctor,
        staffDoctor.userId,
        date,
        undefined,
        stored.id
      )
    ).rejects.toMatchObject({ statusCode: 409, code: "SESSION_HAS_BOOKINGS", count: 1 });
    const dialect = new PgDialect();
    const sessionQuery = dialect.sqlToQuery(where.mock.calls[2][0]);
    expect(sessionQuery.params).toEqual([stored.id, profile.id, 2, true]);
    const bookingQuery = dialect.sqlToQuery(where.mock.calls[3][0]);
    expect(bookingQuery.params).toEqual([profile.id, date, "cancelled", stored.id]);
    expect(bookingQuery.sql).toContain('"appointment"."availability_id" is null');
    expect(insert).not.toHaveBeenCalled();
  });

  it("deletes only the matching date and session scope", async () => {
    const selection = mockSelect([[{ id: staffDoctor.userId }], [profile]]);
    const where = vi.fn<(condition: SQL) => void>();
    db.transaction.mockImplementation(async (run) =>
      run({ select: selection.select, delete: () => ({ where }) })
    );
    const date = "2099-12-08";

    await removeAvailabilityException(staffDoctor, staffDoctor.userId, date, stored.id);

    const query = new PgDialect().sqlToQuery(where.mock.calls[0][0]);
    expect(query.params).toEqual([profile.id, date, stored.id]);
    expect(query.sql).toContain('"doctor_availability_exception"."availability_id" = $3');
  });
});

describe("Availability service", () => {
  it("reads the schedule using the selected user and resolved doctor profile", async () => {
    const { select, where } = mockSelect([
      [{ role: "admin", banned: false }],
      [profile],
      [stored],
    ]);
    db.select.mockImplementation(select);

    await expect(getDoctorAvailability(admin, staffDoctor.userId)).resolves.toEqual([
      stored,
    ]);
    const dialect = new PgDialect();
    expect(
      where.mock.calls.map(([condition]) => dialect.sqlToQuery(condition).params)
    ).toEqual([[admin.userId], [staffDoctor.userId], [profile.id]]);
  });

  it("denies a doctor targeting another user", async () => {
    await expect(getDoctorAvailability(staffDoctor, "other-user")).rejects.toMatchObject({
      statusCode: 403,
    });
    const { select, insert } = mockSave([]);
    await expect(
      saveDoctorAvailability(staffDoctor, "other-user", input)
    ).rejects.toMatchObject({
      statusCode: 403,
    });
    expect(db.select).not.toHaveBeenCalled();
    expect(select).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it.each([
    { ...profile, isActive: false },
    { ...profile, banned: true },
    { ...profile, role: "nurse" },
  ])("rejects an ineligible target under the lock (%j)", async (target) => {
    const caller = { role: "admin", banned: false };
    db.select.mockImplementation(mockSelect([[caller], [target]]).select);
    await expect(getDoctorAvailability(admin, staffDoctor.userId)).rejects.toMatchObject({
      statusCode: 403,
    });

    const { lock, insert } = mockSave([[caller], [{ id: staffDoctor.userId }], [target]]);
    await expect(
      saveDoctorAvailability(admin, staffDoctor.userId, input)
    ).rejects.toMatchObject({
      statusCode: 403,
    });
    expect(lock.mock.calls).toEqual([["update"], ["update", { of: doctor }]]);
    expect(insert).not.toHaveBeenCalled();
  });

  it.each([admin, staffDoctor])(
    "writes exactly one audit row for a no-op save by $role",
    async (actor) => {
      const rows: unknown[][] = [
        [{ id: staffDoctor.userId }],
        [profile],
        [stored],
        [stored],
      ];
      if (actor.role === "admin")
        rows.unshift([{ id: admin.userId, role: "admin", banned: false }]);
      const { insert, values, upsert, insertAudit } = mockSave(rows);

      await expect(
        saveDoctorAvailability(actor, staffDoctor.userId, input)
      ).resolves.toEqual([stored]);
      expect(db.select).not.toHaveBeenCalled();
      expect(insert.mock.calls).toEqual([[doctorAvailability], [auditLog]]);
      expect(values.mock.calls).toEqual([
        [[{ ...session, doctorId: profile.id }]],
        [
          {
            userId: actor.userId,
            action: "availability.updated",
            entityType: "doctor",
            entityId: profile.id,
            metadata: {},
          },
        ],
      ]);
      expect(upsert).toHaveBeenCalledBefore(insertAudit);
    }
  );

  it("does not audit a schedule write that fails", async () => {
    const { insert, upsert } = mockSave([[{ id: staffDoctor.userId }], [profile], []]);
    upsert.mockRejectedValue(new Error("write failed"));
    await expect(
      saveDoctorAvailability(staffDoctor, staffDoctor.userId, input)
    ).rejects.toThrow("write failed");
    expect(insert.mock.calls).toEqual([[doctorAvailability]]);
  });

  it("propagates an audit failure so the transaction rolls back the schedule write", async () => {
    const { insertAudit } = mockSave([[{ id: staffDoctor.userId }], [profile], []]);
    insertAudit.mockRejectedValue(new Error("audit failed"));
    await expect(
      saveDoctorAvailability(staffDoctor, staffDoctor.userId, input)
    ).rejects.toThrow("audit failed");
    expect(insertAudit).toHaveBeenCalledOnce();
  });
});
