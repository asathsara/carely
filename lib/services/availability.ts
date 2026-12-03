import { asc, eq, sql } from "drizzle-orm";
import { availabilityActions } from "@/lib/audit/actions/availability";
import { db } from "@/lib/db";
import type { DbTransaction } from "@/lib/db/types";
import { user } from "@/lib/db/schema/auth";
import { doctor } from "@/lib/db/schema/doctor";
import { doctorAvailability } from "@/lib/db/schema/doctor-availability";
import {
  saveAvailabilitySchema,
  type SaveAvailabilityInput,
} from "@/lib/schemas/availability";
import { assertActiveActor, type Actor } from "@/lib/services/access-policy";
import { recordAudit } from "@/lib/services/audit";
import { ServiceError } from "@/lib/services/service-error";

async function getScheduleDoctorId(
  actor: Actor,
  targetUserId: string,
  tx?: DbTransaction
): Promise<string> {
  const executor = tx ?? db;
  if (actor.role === "admin") {
    await assertActiveActor(actor, executor);
  } else if (actor.role !== "doctor" || actor.userId !== targetUserId) {
    throw new ServiceError("You can only access your own schedule.", 403, "FORBIDDEN");
  }

  if (tx) {
    // Staff changes lock the user before the doctor. Bookings lock only the doctor.
    await tx
      .select({ id: user.id })
      .from(user)
      .where(eq(user.id, targetUserId))
      .for("update");
  }

  const query = executor
    .select({
      id: doctor.id,
      isActive: doctor.isActive,
      banned: user.banned,
      role: user.role,
    })
    .from(doctor)
    .innerJoin(user, eq(doctor.userId, user.id))
    .where(eq(doctor.userId, targetUserId))
    .limit(1);
  const [profile] = await (tx ? query.for("update", { of: doctor }) : query);

  if (!profile) {
    throw new ServiceError("Doctor profile not found.", 404, "DOCTOR_NOT_FOUND");
  }

  if (!profile.isActive || profile.banned || profile.role !== "doctor") {
    throw new ServiceError(
      "The doctor account is inactive or unavailable.",
      403,
      "DOCTOR_INACTIVE"
    );
  }

  return profile.id;
}

function listSchedule(executor: typeof db | DbTransaction, doctorId: string) {
  return executor
    .select()
    .from(doctorAvailability)
    .where(eq(doctorAvailability.doctorId, doctorId))
    .orderBy(asc(doctorAvailability.dayOfWeek), asc(doctorAvailability.sessionNo));
}

export async function getDoctorAvailability(actor: Actor, targetUserId: string) {
  const doctorId = await getScheduleDoctorId(actor, targetUserId);
  return listSchedule(db, doctorId);
}

export async function saveDoctorAvailability(
  actor: Actor,
  targetUserId: string,
  input: SaveAvailabilityInput
) {
  return db.transaction(async (tx) => {
    const doctorId = await getScheduleDoctorId(actor, targetUserId, tx);
    const current = await listSchedule(tx, doctorId);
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
      throw new ServiceError(validated.error.issues[0].message, 400, "INVALID_SCHEDULE");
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
    await recordAudit(tx, {
      actorId: actor.userId,
      action: availabilityActions.updated,
      targetType: "doctor",
      targetId: doctorId,
    });
    return listSchedule(tx, doctorId);
  });
}
