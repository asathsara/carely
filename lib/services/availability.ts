import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema/auth";
import { doctor } from "@/lib/db/schema/doctor";
import { doctorAvailability } from "@/lib/db/schema/doctor-availability";
import {
  saveAvailabilitySchema,
  type SaveAvailabilityInput,
} from "@/lib/schemas/availability";

export class AvailabilityServiceError extends Error {
  constructor(
    message: string,
    public statusCode: number
  ) {
    super(message);
    this.name = "AvailabilityServiceError";
  }
}

async function getActiveDoctorId(userId: string): Promise<string> {
  const [profile] = await db
    .select({
      id: doctor.id,
      isActive: doctor.isActive,
      banned: user.banned,
      role: user.role,
    })
    .from(doctor)
    .innerJoin(user, eq(doctor.userId, user.id))
    .where(eq(doctor.userId, userId))
    .limit(1);

  if (!profile) {
    throw new AvailabilityServiceError(
      "Doctor profile not found. Please contact your administrator.",
      404
    );
  }

  if (!profile.isActive || profile.banned || profile.role !== "doctor") {
    throw new AvailabilityServiceError(
      "Your doctor account is inactive or unavailable.",
      403
    );
  }

  return profile.id;
}

export async function getDoctorAvailability(userId: string) {
  const doctorId = await getActiveDoctorId(userId);

  return db
    .select()
    .from(doctorAvailability)
    .where(eq(doctorAvailability.doctorId, doctorId))
    .orderBy(asc(doctorAvailability.dayOfWeek), asc(doctorAvailability.sessionNo));
}

export async function saveDoctorAvailability(
  userId: string,
  input: SaveAvailabilityInput
) {
  const doctorId = await getActiveDoctorId(userId);

  return db.transaction(async (tx) => {
    // Booking takes the same doctor lock before reading the weekly schedule.
    await tx
      .select({ id: doctor.id })
      .from(doctor)
      .where(eq(doctor.id, doctorId))
      .for("update");
    const current = await tx
      .select()
      .from(doctorAvailability)
      .where(eq(doctorAvailability.doctorId, doctorId));
    const submitted = input.sessions.map((session) => ({
      ...session,
      sessionNo: session.sessionNo ?? 0,
    }));
    const sessionKey = ({
      dayOfWeek,
      sessionNo,
    }: {
      dayOfWeek: number;
      sessionNo: number;
    }) => `${dayOfWeek}:${sessionNo}`;
    const schedule = new Map(
      current.map(
        ({ dayOfWeek, sessionNo, startTime, endTime, maxPatients, isActive }) => [
          sessionKey({ dayOfWeek, sessionNo }),
          {
            dayOfWeek,
            sessionNo,
            startTime: startTime.slice(0, 5),
            endTime: endTime.slice(0, 5),
            maxPatients,
            isActive,
          },
        ]
      )
    );
    for (const session of submitted) schedule.set(sessionKey(session), session);
    const validated = saveAvailabilitySchema.safeParse({
      sessions: [...schedule.values()],
    });
    if (!validated.success) {
      throw new AvailabilityServiceError(validated.error.issues[0].message, 400);
    }

    await tx
      .insert(doctorAvailability)
      .values(submitted.map((session) => ({ ...session, doctorId })))
      .onConflictDoUpdate({
        target: [
          doctorAvailability.doctorId,
          doctorAvailability.dayOfWeek,
          doctorAvailability.sessionNo,
        ],
        set: {
          startTime: sql`excluded.start_time`,
          endTime: sql`excluded.end_time`,
          maxPatients: sql`excluded.max_patients`,
          isActive: sql`excluded.is_active`,
        },
      });
    return tx
      .select()
      .from(doctorAvailability)
      .where(eq(doctorAvailability.doctorId, doctorId))
      .orderBy(asc(doctorAvailability.dayOfWeek), asc(doctorAvailability.sessionNo));
  });
}
