import { beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
const mocks = vi.hoisted(() => ({ transaction: vi.fn(), select: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: mocks }));
vi.mock("@/lib/clinic-time", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/clinic-time")>()),
  colomboNow: () => ({ date: "2026-11-17", time: "10:00:00" }),
}));
import { auditLog } from "@/lib/db/schema/audit-log";
import { appointment } from "@/lib/db/schema/appointment";
import { saveAvailabilitySchema } from "@/lib/schemas/availability";
import {
  bookAppointment,
  cancelAppointment,
  getOpenDatesForDoctor,
} from "@/lib/services/booking";

const input = {
  doctorId: "11111111-1111-4111-8111-111111111111",
  patientId: "22222222-2222-4222-8222-222222222222",
  date: "2026-11-17",
  actor: { userId: "patient-owner", role: "patient" },
};
const clinicSession = {
  id: "55555555-5555-4555-8555-555555555555",
  dayOfWeek: 2,
  startTime: "09:00:00",
  endTime: "12:00:00",
  isActive: true,
  maxPatients: 2,
};
const laterSession = {
  ...clinicSession,
  id: "66666666-6666-4666-8666-666666666666",
  startTime: "16:00:00",
  endTime: "18:00:00",
};

function prepare(
  activeCount: number,
  {
    lastNumber = activeCount,
    alreadyBooked = false,
    role = "patient",
    sessions = [clinicSession],
    blockedSessions = [],
  }: {
    lastNumber?: number;
    alreadyBooked?: boolean;
    role?: string;
    sessions?: (typeof clinicSession)[];
    blockedSessions?: (string | null)[];
  } = {}
) {
  const rows = [
    [{ role, banned: false }],
    [{ userId: input.actor.userId }],
    [{ isActive: true, banned: false, role: "doctor", consultationFee: "1000.00" }],
    blockedSessions.map((sessionId) => ({ sessionId })),
    sessions,
    [{ alreadyBooked, activeCount, lastNumber }],
  ];
  const where = vi.fn();
  const selections = vi.fn();
  const select = vi.fn((columns?: unknown) => {
    selections(columns);
    const query = Object.assign(Promise.resolve(rows.shift() ?? []), {
      from: () => query,
      where: (condition: unknown) => {
        where(condition);
        return query;
      },
      limit: () => query,
      innerJoin: () => query,
      for: () => query,
    });
    return query;
  });
  const values = vi.fn((record) => ({
    returning: async () => [{ id: "new-booking", ...record }],
  }));
  const insert = vi.fn(() => ({ values }));
  mocks.transaction.mockImplementation(async (run) => run({ select, insert }));
  return { insert, values, where, selections };
}
beforeEach(() => vi.resetAllMocks());
describe("Booking capacity", () => {
  it("rejects a booking when the date has been blocked since discovery", async () => {
    const { insert } = prepare(0, { blockedSessions: [null] });
    await expect(bookAppointment(input)).resolves.toMatchObject({
      success: false,
      statusCode: 409,
      code: "DATE_BLOCKED",
    });
    expect(insert).not.toHaveBeenCalled();
  });

  it("rejects a blocked session while allowing a different session on the date", async () => {
    const { insert } = prepare(0, { blockedSessions: [clinicSession.id] });
    await expect(
      bookAppointment({ ...input, sessionId: clinicSession.id })
    ).resolves.toMatchObject({
      success: false,
      statusCode: 409,
      code: "SESSION_BLOCKED",
    });
    expect(insert).not.toHaveBeenCalled();

    const { values } = prepare(0, {
      blockedSessions: [clinicSession.id],
      sessions: [clinicSession, laterSession],
    });
    await expect(bookAppointment(input)).resolves.toMatchObject({ success: true });
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({ availabilityId: laterSession.id })
    );
  });

  it("books an available place with the next appointment number", async () => {
    const { insert, values } = prepare(1);
    const result = await bookAppointment(input);
    expect(result).toMatchObject({
      success: true,
      appointmentNo: 2,
    });
    expect(insert).toHaveBeenNthCalledWith(1, appointment);
    expect(values).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        patientId: input.patientId,
        doctorId: input.doctorId,
        appointmentNo: 2,
      })
    );
    expect(values.mock.calls[0][0]).not.toHaveProperty("visitReasonId");
    expect(result.appointment).not.toHaveProperty("visitReasonId");
  });
  it("rejects a full clinic without inserting an appointment", async () => {
    const { insert } = prepare(2);
    expect(await bookAppointment(input)).toMatchObject({
      success: false,
      statusCode: 409,
      code: "SESSION_FULL",
    });
    expect(insert).not.toHaveBeenCalled();
  });

  it("starts an empty session at number 1 and saves its hours with the appointment", async () => {
    const { values, where, selections } = prepare(0, {
      sessions: [laterSession],
      lastNumber: 0,
    });
    const response = await bookAppointment({ ...input, sessionId: laterSession.id });

    expect(response).toMatchObject({ success: true, appointmentNo: 1 });
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        availabilityId: laterSession.id,
        sessionStartTime: laterSession.startTime,
        sessionEndTime: laterSession.endTime,
      })
    );
    const dialect = new PgDialect();
    expect(dialect.sqlToQuery(where.mock.calls[4][0]).params).toContain(laterSession.id);
    const { activeCount, alreadyBooked, lastNumber } = selections.mock.calls[5][0];
    expect(dialect.sqlToQuery(activeCount)).toMatchObject({
      params: [laterSession.id],
    });
    const duplicateCheck = dialect.sqlToQuery(alreadyBooked);
    expect(duplicateCheck.sql).toContain('"appointment"."availability_id" = $2');
    expect(duplicateCheck.params).toEqual([input.patientId, laterSession.id]);
    expect(dialect.sqlToQuery(lastNumber)).toMatchObject({
      sql: expect.stringContaining('"appointment"."availability_id" = $1'),
      params: [laterSession.id],
    });
  });

  it("asks for a session when a caller only sends a date with multiple choices", async () => {
    const { insert } = prepare(0, { sessions: [clinicSession, laterSession] });
    expect(await bookAppointment(input)).toMatchObject({ code: "SESSION_REQUIRED" });
    expect(insert).not.toHaveBeenCalled();
  });

  it("rejects a session whose hours changed after the booking was reviewed", async () => {
    const { insert } = prepare(0, { sessions: [laterSession] });
    expect(
      await bookAppointment({
        ...input,
        sessionId: laterSession.id,
        expectedSession: { startTime: "15:00:00", endTime: "17:00:00" },
      })
    ).toMatchObject({ code: "SESSION_CHANGED", statusCode: 409 });
    expect(insert).not.toHaveBeenCalled();
  });
  it("fills a freed place with a token higher than the cancelled token", async () => {
    prepare(1, { lastNumber: 2 });
    expect(await bookAppointment(input)).toMatchObject({
      success: true,
      appointmentNo: 3,
    });
  });

  it.each(["patient", "receptionist"])(
    "rejects a duplicate booking for the same session by a %s",
    async (role) => {
      const { insert } = prepare(1, { alreadyBooked: true, role });
      await expect(
        bookAppointment({
          ...input,
          sessionId: clinicSession.id,
          actor: { ...input.actor, role },
        })
      ).resolves.toMatchObject({
        success: false,
        statusCode: 409,
        code: "APPOINTMENT_ALREADY_BOOKED",
      });
      expect(insert).not.toHaveBeenCalled();
    }
  );
});

describe("Daily clinic sessions", () => {
  it("hides the blocked date while keeping the next recurring session", async () => {
    const rows = [
      [
        {
          isActive: true,
          banned: false,
          role: "doctor",
          name: "Dr. Test",
          specialtyName: null,
        },
      ],
      [clinicSession, laterSession],
      [],
      [{ date: input.date, sessionId: null }],
    ];
    mockDiscovery(rows);

    const result = await getOpenDatesForDoctor(input.doctorId);
    expect(result.dates.map(({ date }) => date)).toEqual(["2026-11-24", "2026-11-24"]);
    expect(result.unavailableDates.some(({ date }) => date === input.date)).toBe(false);
  });

  it("keeps the other session bookable on a partially blocked date", async () => {
    mockDiscovery([
      [
        {
          isActive: true,
          banned: false,
          role: "doctor",
          name: "Dr. Test",
          specialtyName: null,
        },
      ],
      [clinicSession, laterSession],
      [],
      [{ date: input.date, sessionId: clinicSession.id }],
    ]);

    const result = await getOpenDatesForDoctor(input.doctorId);
    expect(result.dates.filter(({ date }) => date === input.date)).toMatchObject([
      { sessionId: laterSession.id, availableCount: 2 },
    ]);
    expect(result.dates.filter(({ date }) => date === "2026-11-24")).toHaveLength(2);
  });

  it("accepts adjoining sessions, rejects overlaps and lets doctors disable a session", () => {
    const first = {
      dayOfWeek: 2,
      startTime: "09:00",
      endTime: "12:00",
      isActive: true,
      maxPatients: 2,
    };
    const second = { ...first, sessionNo: 1, startTime: "12:00", endTime: "14:00" };
    expect(saveAvailabilitySchema.safeParse({ sessions: [first, second] }).success).toBe(
      true
    );
    const overlap = { ...second, startTime: "11:00" };
    expect(saveAvailabilitySchema.safeParse({ sessions: [first, overlap] }).success).toBe(
      false
    );
    expect(
      saveAvailabilitySchema.safeParse({
        sessions: [first, { ...overlap, isActive: false }],
      }).success
    ).toBe(true);
  });

  it.each([
    { reason: "full", bookedCount: 2, alreadyBooked: false },
    { reason: "already booked by the patient", bookedCount: 1, alreadyBooked: true },
  ])(
    "keeps the other session available when one is $reason",
    async ({ bookedCount, alreadyBooked }) => {
      const rows = [
        [
          {
            isActive: true,
            banned: false,
            role: "doctor",
            name: "Dr. Test",
            specialtyName: null,
          },
        ],
        [clinicSession, laterSession],
        [
          {
            date: input.date,
            sessionId: clinicSession.id,
            bookedCount,
            alreadyBooked,
          },
        ],
      ];
      mockDiscovery(rows);

      const result = await getOpenDatesForDoctor(input.doctorId, {
        patientId: input.patientId,
      });
      expect(result.dates.filter(({ date }) => date === input.date)).toMatchObject([
        { sessionId: laterSession.id, availableCount: 2 },
      ]);
      expect(result.unavailableDates.some(({ date }) => date === input.date)).toBe(false);
    }
  );
});

function mockDiscovery(rows: unknown[][]) {
  mocks.select.mockImplementation(() => {
    const query = Object.assign(Promise.resolve(rows.shift() ?? []), {
      from: () => query,
      where: () => query,
      limit: () => query,
      innerJoin: () => query,
      leftJoin: () => query,
      orderBy: () => query,
      groupBy: () => query,
    });
    return query;
  });
}

describe("Appointment cancellation", () => {
  const appointmentId = "44444444-4444-4444-8444-444444444444";

  function prepareCancellation(
    role: string,
    { status = "booked", checkedIn = false, date = input.date } = {}
  ) {
    const rows = [
      [{ role, banned: false }],
      [{ patientUserId: null }],
      [{ id: appointmentId, status, appointmentDate: date, sessionEndTime: "12:00:00" }],
      checkedIn ? [{ id: "queue-entry" }] : [],
    ];
    const select = vi.fn(() => {
      const query = Object.assign(Promise.resolve(rows.shift() ?? []), {
        from: () => query,
        where: () => query,
        limit: () => query,
        innerJoin: () => query,
        for: () => query,
      });
      return query;
    });
    const set = vi.fn(() => ({ where: async () => undefined }));
    const update = vi.fn(() => ({ set }));
    const values = vi.fn(() => ({ returning: async () => [] }));
    const insert = vi.fn(() => ({ values }));
    mocks.transaction.mockImplementation(async (run) => run({ select, update, insert }));
    return { update, set, insert, values };
  }

  it.each(["receptionist", "admin"])(
    "records a walk-in cancellation by a %s",
    async (role) => {
      const actor = { role, userId: "staff-member" };
      const { update, set, insert, values } = prepareCancellation(role);

      await expect(cancelAppointment({ appointmentId, actor })).resolves.toEqual({
        success: true,
      });
      expect(update).toHaveBeenCalledWith(appointment);
      expect(set).toHaveBeenCalledWith({
        status: "cancelled",
        cancelledBy: actor.userId,
        updatedAt: expect.any(Date),
      });
      expect(insert).toHaveBeenCalledWith(auditLog);
      expect(values).toHaveBeenCalledWith({
        userId: actor.userId,
        action: "appointment.cancelled",
        entityType: "appointment",
        entityId: appointmentId,
        metadata: { fromStatus: "booked", toStatus: "cancelled" },
      });
    }
  );

  it("preserves the original audit record when cancellation is retried", async () => {
    const { update, insert } = prepareCancellation("admin", { status: "cancelled" });
    const actor = { role: "admin", userId: "other-staff-member" };

    await expect(cancelAppointment({ appointmentId, actor })).resolves.toEqual({
      success: true,
    });
    expect(update).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it("rejects cancellation after check-in", async () => {
    const { update } = prepareCancellation("receptionist", { checkedIn: true });
    const actor = { role: "receptionist", userId: "staff-member" };

    await expect(cancelAppointment({ appointmentId, actor })).resolves.toMatchObject({
      statusCode: 409,
    });
    expect(update).not.toHaveBeenCalled();
  });

  it("hides a walk-in appointment from a patient attempting cancellation", async () => {
    const { update } = prepareCancellation("patient");

    await expect(
      cancelAppointment({ appointmentId, actor: input.actor })
    ).resolves.toMatchObject({ statusCode: 404 });
    expect(update).not.toHaveBeenCalled();
  });
});
