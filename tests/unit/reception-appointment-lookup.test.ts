import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  select: vi.fn(),
  getOpenDatesForDoctor: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: mocks.getSession } } }));
vi.mock("@/lib/db", () => ({ db: { select: mocks.select } }));
vi.mock("@/lib/clinic-time", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/clinic-time")>()),
  colomboNow: () => ({ date: "2026-11-17", time: "10:00:00" }),
}));
vi.mock("@/lib/services/booking", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/services/booking")>()),
  getOpenDatesForDoctor: mocks.getOpenDatesForDoctor,
}));

import { GET as adminLookup } from "@/app/api/admin/appointments/route";
import { GET as openDates } from "@/app/api/appointments/open-dates/route";
import { POST as bookAppointment } from "@/app/api/reception/appointments/route";
import { GET as listDoctors } from "@/app/api/reception/doctors/route";
import { GET as patientDetails } from "@/app/api/reception/patients/[id]/route";
import { GET as receptionLookup } from "@/app/api/reception/patients/appointments/route";
import { GET as searchPatients } from "@/app/api/reception/patients/search/route";
import { POST as registerPatient } from "@/app/api/reception/patients/route";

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

function request(patientNo: string, role = "receptionist") {
  const path =
    role === "admin" ? "admin/appointments" : "reception/patients/appointments";
  return new Request(
    `http://localhost/api/${path}?${new URLSearchParams({ patientNo })}`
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
  it.each(["admin", "patient", "doctor", "nurse", "pharmacist"])(
    "returns 403 for a %s before querying the database",
    async (role) => {
      mocks.getSession.mockResolvedValue({ user: { id: "user-id", role } });

      const response = await receptionLookup(request(patient.patientNo));
      expect(response.status).toBe(403);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(mocks.select).not.toHaveBeenCalled();
    }
  );

  it.each(["receptionist", "patient", "doctor", "nurse", "pharmacist"])(
    "denies a %s on the admin lookup",
    async (role) => {
      mocks.getSession.mockResolvedValue({ user: { id: "user-id", role } });
      expect((await adminLookup(request(patient.patientNo, "admin"))).status).toBe(403);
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

      const lookup = role === "admin" ? adminLookup : receptionLookup;
      const response = await lookup(request(" pat-000012 ", role));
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

    const response = await receptionLookup(request("PAT-000099"));
    expect(response.status).toBe(404);
  });

  it.each([
    ["receptionist", receptionLookup],
    ["admin", adminLookup],
  ])("rejects an invalid number for a %s before querying", async (role, lookup) => {
    mockRecords(role);
    expect((await lookup(request("PAT-12", role))).status).toBe(400);
    expect(mocks.select).not.toHaveBeenCalled();
  });
});

describe("Reception route access", () => {
  it.each([
    ["GET", "patients/search", searchPatients],
    [
      "GET",
      "patients/patient-id",
      (request: Request) =>
        patientDetails(request, { params: Promise.resolve({ id: "patient-id" }) }),
    ],
    ["POST", "patients", registerPatient],
    ["POST", "appointments", bookAppointment],
    ["GET", "doctors", listDoctors],
  ])("denies an active admin on %s /api/reception/%s", async (method, path, handler) => {
    mocks.getSession.mockResolvedValue({
      user: { id: "admin", role: "admin", banned: false },
    });
    const response = await handler(
      new Request(`http://localhost/api/reception/${path}`, { method })
    );
    expect(response.status).toBe(403);
    expect(mocks.select).not.toHaveBeenCalled();
  });
});

describe("Appointment availability scope", () => {
  const doctorId = "11111111-1111-4111-8111-111111111111";
  const patientId = "22222222-2222-4222-8222-222222222222";
  const url = `http://localhost/api/appointments/open-dates?doctorId=${doctorId}`;

  it.each([
    ["admin", "", undefined],
    ["patient", "", { userId: "caller" }],
    ["receptionist", `&patientId=${patientId}`, { patientId }],
  ])("preserves availability for a %s", async (role, query, scope) => {
    mocks.getSession.mockResolvedValue({ user: { id: "caller", role } });
    mocks.getOpenDatesForDoctor.mockResolvedValue({ dates: [] });
    expect((await openDates(new Request(url + query))).status).toBe(200);
    expect(mocks.getOpenDatesForDoctor).toHaveBeenCalledWith(doctorId, scope);
  });

  it.each(["admin", "patient"])("blocks a patient ID supplied by a %s", async (role) => {
    mocks.getSession.mockResolvedValue({ user: { id: "caller", role } });
    expect((await openDates(new Request(`${url}&patientId=${patientId}`))).status).toBe(
      403
    );
    expect(mocks.getOpenDatesForDoctor).not.toHaveBeenCalled();
  });
});
