import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ select: vi.fn(), getSession: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: { select: mocks.select } }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: mocks.getSession } } }));

import { GET } from "@/app/api/pharmacy/prescriptions/route";
import { getPatientAppointments } from "@/lib/services/patient-booking";
import { getPatientVisitSummary } from "@/lib/services/patient-visit";

const patient = { userId: "patient-user", role: "patient" };
const appointmentId = "11111111-1111-4111-8111-111111111111";
const dialect = new PgDialect();

function mockRows(...rows: unknown[][]) {
  const where = vi.fn<(condition: SQL) => void>();
  mocks.select.mockImplementation(() => {
    const query = Object.assign(Promise.resolve(rows.shift() ?? []), {
      from: () => query,
      innerJoin: () => query,
      leftJoin: () => query,
      where: (condition: SQL) => {
        where(condition);
        return query;
      },
      limit: () => query,
      offset: () => query,
      orderBy: () => query,
    });
    return query;
  });
  return where;
}

beforeEach(() => vi.resetAllMocks());

describe("Patient visit history", () => {
  it("lists a completed encounter in Past even while the appointment is still booked", async () => {
    mockRows(
      [{ role: "patient", banned: false }],
      [
        {
          id: appointmentId,
          status: "booked",
          date: "9999-01-01",
          encounterStatus: "completed",
          queueEntryId: "queue-id",
        },
      ]
    );

    expect(await getPatientAppointments(patient.userId)).toMatchObject([
      {
        id: appointmentId,
        status: "completed",
        isUpcoming: false,
        hasVisitSummary: true,
        canCancel: false,
      },
    ]);
  });

  it("looks up only the signed-in patient's completed visit", async () => {
    const where = mockRows([{ role: "patient", banned: false }], []);

    expect(await getPatientVisitSummary(appointmentId, patient)).toBeNull();
    expect(mocks.select).toHaveBeenCalledTimes(2);
    expect(dialect.sqlToQuery(where.mock.calls[1][0])).toMatchObject({
      sql: '("appointment"."id" = $1 and "patient"."user_id" = $2 and "encounter"."status" = $3 and "appointment"."status" <> $4)',
      params: [appointmentId, patient.userId, "completed", "cancelled"],
    });
  });

  it("reads the existing clinical notes for the visit with the original prescription directions", async () => {
    const encounterId = "22222222-2222-4222-8222-222222222222";
    const account = { role: "patient", banned: false };
    const visit = {
      date: "2026-11-30",
      appointmentNo: 3,
      doctorName: "Doctor One",
    };
    const notes = [
      { id: "note-id-1", content: "Visit observations" },
      { id: "note-id-2", content: "Follow-up instructions" },
    ];
    const prescription = {
      id: "prescription-id",
      encounterId,
      appointmentId,
      doctorId: "doctor-id",
      doctorName: visit.doctorName,
      visitDate: visit.date,
      appointmentNo: visit.appointmentNo,
      hasVisitSummary: true,
      status: "issued",
      createdAt: new Date("2026-11-30T04:00Z"),
    };
    const medicine = {
      id: "item-id",
      medicineId: null,
      name: "Example medicine",
      strength: null,
      form: null,
      dosage: "Prescription dose text",
      frequency: "Prescription schedule text",
      durationDays: 2,
      quantity: 2,
      instructions: "Prescription instructions",
    };
    const where = mockRows(
      [account],
      [{ ...visit, encounterId }],
      notes,
      [account],
      [{ id: "patient-profile-id" }],
      [prescription],
      [{ ...medicine, prescriptionId: prescription.id }]
    );

    const result = await getPatientVisitSummary(appointmentId, patient);

    expect(result).toMatchObject({
      ...visit,
      notes,
      prescriptions: [{ id: prescription.id, items: [medicine] }],
    });
    expect(dialect.sqlToQuery(where.mock.calls[2][0])).toMatchObject({
      sql: '"clinical_note"."encounter_id" = $1',
      params: [encounterId],
    });
  });
});

describe("Pharmacy prescription search", () => {
  function request(query: string) {
    return new Request(
      `http://localhost/api/pharmacy/prescriptions?${new URLSearchParams({ q: query })}`
    );
  }

  it("requires a pharmacist session", async () => {
    mocks.getSession.mockResolvedValue({
      user: { id: patient.userId, role: patient.role },
    });

    const response = await GET(request("PAT-000123"));

    expect(response.status).toBe(403);
    expect(mocks.select).not.toHaveBeenCalled();
  });

  it("returns separate prescriptions for people with the same name and supports patient numbers", async () => {
    mocks.getSession.mockResolvedValue({ user: { id: "staff-id", role: "pharmacist" } });
    const first = {
      id: "first-prescription",
      patientName: "Patient Test",
      patientNo: "PAT-000123",
      doctorName: "Doctor One",
      createdAt: new Date("2026-11-30T04:00Z"),
      status: "issued",
    };
    const second = { ...first, id: "second-prescription", patientNo: "PAT-000199" };
    const where = mockRows(
      [{ role: "pharmacist", banned: false }],
      [first, second],
      [{ role: "pharmacist", banned: false }],
      [first]
    );

    const byName = await GET(request("patient test"));
    expect(byName.status).toBe(200);
    expect(byName.headers.get("Cache-Control")).toBe("no-store");
    expect(await byName.json()).toEqual({
      prescriptions: [first, second].map(({ createdAt, ...match }) => ({
        ...match,
        createdAt: createdAt.toISOString(),
      })),
      hasMore: false,
    });
    expect(dialect.sqlToQuery(where.mock.calls[1][0])).toMatchObject({
      sql: '("patient"."patient_no" = $1 or "patient"."full_name" ilike $2)',
      params: ["PATIENT TEST", "%patient test%"],
    });

    const byNumber = await GET(request(" pat-000123 "));
    expect(byNumber.status).toBe(200);
    expect(await byNumber.json()).toMatchObject({
      prescriptions: [{ patientNo: first.patientNo }],
    });
    expect(dialect.sqlToQuery(where.mock.calls[3][0]).params[0]).toBe(first.patientNo);
  });
});
