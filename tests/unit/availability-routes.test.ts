import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  getDoctorAvailability: vi.fn(),
  saveDoctorAvailability: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: mocks.getSession } } }));
vi.mock("@/lib/services/availability", () => mocks);

import * as adminRoute from "@/app/api/admin/doctors/[userId]/availability/route";
import * as doctorRoute from "@/app/api/doctor/availability/route";
import { ServiceError } from "@/lib/services/service-error";

const target = "selected-doctor-user";
const context = { params: Promise.resolve({ userId: target }) };
const adminUrl = `http://localhost/api/admin/doctors/${target}/availability`;
const doctorUrl = `http://localhost/api/doctor/availability?userId=${target}`;
const schedule = {
  sessions: [
    {
      dayOfWeek: 1,
      startTime: "09:00",
      endTime: "12:00",
      maxPatients: 10,
      isActive: true,
    },
  ],
};

function post(url: string, payload: unknown = schedule) {
  return new Request(url, { method: "POST", body: JSON.stringify(payload) });
}

function signIn(role: string) {
  const actor = { userId: `${role}-caller`, role };
  mocks.getSession.mockResolvedValue({ user: { id: actor.userId, role } });
  return actor;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getDoctorAvailability.mockResolvedValue([]);
  mocks.saveDoctorAvailability.mockResolvedValue([]);
});

describe("Availability routes", () => {
  it("uses the session doctor for both methods regardless of query parameters", async () => {
    const actor = signIn("doctor");
    expect((await doctorRoute.GET(new Request(doctorUrl))).status).toBe(200);
    expect((await doctorRoute.POST(post(doctorUrl))).status).toBe(200);
    expect(mocks.getDoctorAvailability).toHaveBeenCalledWith(actor, actor.userId);
    expect(mocks.saveDoctorAvailability).toHaveBeenCalledWith(
      actor,
      actor.userId,
      schedule
    );
  });

  it("rejects a doctor POST body containing a target", async () => {
    signIn("doctor");
    const response = await doctorRoute.POST(
      post(doctorUrl, { ...schedule, userId: target })
    );
    expect(response.status).toBe(400);
    expect(mocks.saveDoctorAvailability).not.toHaveBeenCalled();
  });

  it("uses the path target and session admin for both methods", async () => {
    const actor = signIn("admin");
    const read = await adminRoute.GET(new Request(adminUrl), context);
    const write = await adminRoute.POST(post(adminUrl), context);
    expect(read.status).toBe(200);
    expect(write.status).toBe(200);
    expect(read.headers.get("Cache-Control")).toBe("no-store");
    await expect(read.json()).resolves.toEqual({ availability: [] });
    expect(mocks.getDoctorAvailability).toHaveBeenCalledWith(actor, target);
    expect(mocks.saveDoctorAvailability).toHaveBeenCalledWith(actor, target, schedule);
  });

  it.each(["doctor", "patient", "nurse", "receptionist", "pharmacist"])(
    "rejects %s on both admin methods",
    async (role) => {
      signIn(role);
      expect((await adminRoute.GET(new Request(adminUrl), context)).status).toBe(403);
      expect((await adminRoute.POST(post(adminUrl), context)).status).toBe(403);
      expect(mocks.getDoctorAvailability).not.toHaveBeenCalled();
      expect(mocks.saveDoctorAvailability).not.toHaveBeenCalled();
    }
  );

  it("rejects an admin on the doctor endpoint", async () => {
    signIn("admin");
    expect((await doctorRoute.GET(new Request(doctorUrl))).status).toBe(403);
    expect((await doctorRoute.POST(post(doctorUrl))).status).toBe(403);
  });

  it("returns the service status for unavailable targets", async () => {
    signIn("admin");
    mocks.getDoctorAvailability.mockRejectedValue(
      new ServiceError("Doctor profile not found.", 404, "DOCTOR_NOT_FOUND")
    );
    mocks.saveDoctorAvailability.mockRejectedValue(
      new ServiceError(
        "The doctor account is inactive or unavailable.",
        403,
        "DOCTOR_INACTIVE"
      )
    );
    expect((await adminRoute.GET(new Request(adminUrl), context)).status).toBe(404);
    expect((await adminRoute.POST(post(adminUrl), context)).status).toBe(403);
  });
});
