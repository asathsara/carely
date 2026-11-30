import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ transaction: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: mocks }));
vi.mock("@/lib/clinic-time", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/clinic-time")>()),
  colomboNow: () => ({ date: "2026-11-17", time: "10:00:00" }),
}));
import { auditLog } from "@/lib/db/schema/audit-log";
import { appointment } from "@/lib/db/schema/appointment";
import { bookAppointment, cancelAppointment } from "@/lib/services/booking";

const input = {
  doctorId: "11111111-1111-4111-8111-111111111111",
  patientId: "22222222-2222-4222-8222-222222222222",
  date: "2026-11-17",
  actor: { userId: "patient-owner", role: "patient" },
};
const visitReasonId = "33333333-3333-4333-8333-333333333333";

function prepare(
  activeCount: number,
  {
    visitReasonMatches,
    lastNumber = activeCount,
    alreadyBooked = false,
    role = "patient",
  }: {
    visitReasonMatches?: boolean;
    lastNumber?: number;
    alreadyBooked?: boolean;
    role?: string;
  } = {}
) {
  const rows = [
    [{ role, banned: false }],
    [{ userId: input.actor.userId }],
    [{ isActive: true, banned: false, role: "doctor", consultationFee: "1000.00" }],
    ...(visitReasonMatches === undefined
      ? []
      : [visitReasonMatches ? [{ id: visitReasonId }] : []]),
    [{ isActive: true, endTime: "12:00:00", maxPatients: 2 }],
    [{ alreadyBooked, activeCount, lastNumber }],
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
  const values = vi.fn((record) => ({
    returning: async () => [{ id: "new-booking", ...record }],
  }));
  const insert = vi.fn(() => ({ values }));
  mocks.transaction.mockImplementation(async (run) => run({ select, insert }));
  return { insert, values };
}
beforeEach(() => vi.resetAllMocks());
describe("Booking capacity", () => {
  it("books an available place with the next appointment number", async () => {
    const { values } = prepare(1);
    expect(await bookAppointment(input)).toMatchObject({
      success: true,
      appointmentNo: 2,
    });
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        patientId: input.patientId,
        doctorId: input.doctorId,
        appointmentNo: 2,
      })
    );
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
  it("fills a freed place with a token higher than the cancelled token", async () => {
    prepare(1, { lastNumber: 2 });
    expect(await bookAppointment(input)).toMatchObject({
      success: true,
      appointmentNo: 3,
    });
  });

  it.each(["patient", "receptionist"])(
    "rejects a duplicate booking by a %s before inserting an appointment",
    async (role) => {
      const { insert } = prepare(1, { alreadyBooked: true, role });
      await expect(
        bookAppointment({ ...input, actor: { ...input.actor, role } })
      ).resolves.toMatchObject({
        success: false,
        statusCode: 409,
        code: "APPOINTMENT_ALREADY_BOOKED",
      });
      expect(insert).not.toHaveBeenCalled();
    }
  );
});

describe("Booking with a visit reason", () => {
  it("saves the matched visit reason with the appointment", async () => {
    const { values } = prepare(0, { visitReasonMatches: true });
    expect(await bookAppointment({ ...input, visitReasonId })).toMatchObject({
      success: true,
    });
    expect(values).toHaveBeenCalledWith(expect.objectContaining({ visitReasonId }));
  });

  it("rejects a visit reason that does not match the doctor", async () => {
    const { insert } = prepare(0, { visitReasonMatches: false });
    expect(await bookAppointment({ ...input, visitReasonId })).toMatchObject({
      success: false,
      code: "REASON_DOCTOR_MISMATCH",
    });
    expect(insert).not.toHaveBeenCalled();
  });
});

describe("Appointment cancellation", () => {
  const appointmentId = "44444444-4444-4444-8444-444444444444";

  function prepareCancellation(
    role: string,
    { status = "booked", checkedIn = false, date = input.date } = {}
  ) {
    const rows = [
      [{ role, banned: false }],
      [{ doctorId: input.doctorId, patientUserId: null, date }],
      [{ endTime: "12:00:00" }],
      [{ id: appointmentId, status }],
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
