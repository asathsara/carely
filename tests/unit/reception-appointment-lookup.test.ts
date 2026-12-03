import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  select: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: mocks.getSession } } }));
vi.mock("@/lib/db", () => ({ db: { select: mocks.select } }));
vi.mock("@/lib/clinic-time", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/clinic-time")>()),
  colomboNow: () => ({ date: "2026-11-17", time: "10:00:00" }),
}));

import { GET } from "@/app/api/reception/patients/appointments/route";

const patient = {
  id: "patient-id",
  patientNo: "PAT-000012",
  fullName: "Walk-in patient",
};
const booking = {
  id: "appointment-id",
  patientName: patient.fullName,
  patientNo: patient.patientNo,
  doctorName: "Dr. Test",
  date: "2026-11-17",
  appointmentNo: 2,
  status: "booked",
  queueStatus: null,
  endTime: "12:00:00",
};

function request(patientNo: string) {
  return new Request(
    `http://localhost/api/reception/patients/appointments?${new URLSearchParams({ patientNo })}`
  );
}

function mockRecords(role: string, record = [patient], appointments: unknown[] = []) {
  mocks.getSession.mockResolvedValue({ user: { id: "staff-id", role, banned: false } });
  const records = [[{ role, banned: false }], record, appointments];
  const where = vi.fn();
  mocks.select.mockImplementation(() => {
    const query = Object.assign(Promise.resolve(records.shift()), {
      from: () => query,
      where: (condition: unknown) => {
        where(condition);
        return query;
      },
      innerJoin: () => query,
      leftJoin: () => query,
      limit: () => query,
      orderBy: () => query,
    });
    return query;
  });
  return where;
}

beforeEach(() => vi.resetAllMocks());

describe("Patient number appointment lookup", () => {
  it.each(["patient", "doctor", "nurse", "pharmacist"])(
    "returns 403 for a %s before querying the database",
    async (role) => {
      mocks.getSession.mockResolvedValue({ user: { id: "user-id", role } });

      const response = await GET(request(patient.patientNo));
      expect(response.status).toBe(403);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(mocks.select).not.toHaveBeenCalled();
    }
  );

  it.each(["receptionist", "admin"])(
    "returns active appointments and history for a %s",
    async (role) => {
      const where = mockRecords(
        role,
        [patient],
        [
          booking,
          { ...booking, id: "future", date: "2026-11-30" },
          { ...booking, id: "past", date: "2026-11-16" },
          { ...booking, id: "cancelled", status: "cancelled" },
          { ...booking, id: "checked-in", queueStatus: "waiting" },
          { ...booking, id: "ended", endTime: "10:00:00" },
        ]
      );

      const response = await GET(request(" pat-000012 "));
      expect(response.status).toBe(200);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(await response.json()).toMatchObject({
        patient: { patientNo: patient.patientNo, fullName: patient.fullName },
        appointments: [
          { id: booking.id, canCancel: true, isUpcoming: true },
          { id: "future", canCancel: true, isUpcoming: true },
          { id: "past", canCancel: false, isUpcoming: false },
          { id: "cancelled", canCancel: false, isUpcoming: false },
          { id: "checked-in", canCancel: false, isUpcoming: true },
          { id: "ended", canCancel: false, isUpcoming: false },
        ],
      });
      const dialect = new PgDialect();
      expect(dialect.sqlToQuery(where.mock.calls[1][0])).toMatchObject({
        sql: '"patient"."patient_no" = $1',
        params: [patient.patientNo],
      });
      expect(dialect.sqlToQuery(where.mock.calls[2][0])).toMatchObject({
        sql: '"appointment"."patient_id" = $1',
        params: [patient.id],
      });
    }
  );

  it("returns 404 for an unknown patient number", async () => {
    mockRecords("receptionist", []);

    const response = await GET(request("PAT-000099"));
    expect(response.status).toBe(404);
  });

  it("returns 400 for an invalid patient number without querying the database", async () => {
    mockRecords("receptionist");

    const response = await GET(request("PAT-12"));
    expect(response.status).toBe(400);
    expect(mocks.select).not.toHaveBeenCalled();
  });
});
