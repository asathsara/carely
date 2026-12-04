import { and, asc, count, eq, gte, isNull, ne, or, sql } from "drizzle-orm";
import { availabilityActions } from "@/lib/audit/actions/availability";
import { clinicDayOfWeek, colomboNow } from "@/lib/clinic-time";
import { db } from "@/lib/db";
import type { DbTransaction } from "@/lib/db/types";
import { user } from "@/lib/db/schema/auth";
import { appointment } from "@/lib/db/schema/appointment";
import { doctor } from "@/lib/db/schema/doctor";
import { doctorAvailability } from "@/lib/db/schema/doctor-availability";
import { doctorAvailabilityException } from "@/lib/db/schema/doctor-availability-exception";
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

export async function countBookingsOnDate(
  tx: DbTransaction,
  doctorId: string,
  date: string,
  sessionId?: string
) {
  const [result] = await tx
    .select({ count: count() })
    .from(appointment)
    .where(
      and(
        eq(appointment.doctorId, doctorId),
        eq(appointment.appointmentDate, date),
        ne(appointment.status, "cancelled"),
        // A legacy booking without a session cannot safely be ruled out.
        sessionId
          ? or(
              eq(appointment.availabilityId, sessionId),
              isNull(appointment.availabilityId)
            )
          : undefined
      )
    );
  return result.count;
}

export class DateHasBookingsError extends ServiceError {
  constructor(
    public count: number,
    scope: "date" | "session" = "date"
  ) {
    const target = scope === "date" ? "on this date" : "for this session";
    super(
      count === 1
        ? `1 appointment exists ${target}. Cancel it first.`
        : `${count} appointments exist ${target}. Cancel them first.`,
      409,
      scope === "session" ? "SESSION_HAS_BOOKINGS" : "DATE_HAS_BOOKINGS"
    );
  }
}

function checkExceptionDate(date: string) {
  if (date < colomboNow().date) {
    throw new ServiceError("Choose today or a future date.", 400, "PAST_DATE");
  }
}

export async function listAvailabilityExceptions(actor: Actor, targetUserId: string) {
  const doctorId = await getScheduleDoctorId(actor, targetUserId);
  return db
    .select({
      exceptionDate: doctorAvailabilityException.exceptionDate,
      reason: doctorAvailabilityException.reason,
      sessionId: doctorAvailabilityException.availabilityId,
      session: {
        startTime: doctorAvailability.startTime,
        endTime: doctorAvailability.endTime,
      },
    })
    .from(doctorAvailabilityException)
    .leftJoin(
      doctorAvailability,
      eq(doctorAvailability.id, doctorAvailabilityException.availabilityId)
    )
    .where(
      and(
        eq(doctorAvailabilityException.doctorId, doctorId),
        gte(doctorAvailabilityException.exceptionDate, colomboNow().date)
      )
    )
    .orderBy(
      asc(doctorAvailabilityException.exceptionDate),
      asc(doctorAvailability.startTime)
    );
}

export async function addAvailabilityException(
  actor: Actor,
  targetUserId: string,
  date: string,
  reason?: string,
  sessionId?: string
) {
  return db.transaction(
    async (tx) => {
      const doctorId = await getScheduleDoctorId(actor, targetUserId, tx);
      checkExceptionDate(date);
      let session: { startTime: string; endTime: string } | null = null;
      if (sessionId) {
        [session] = await tx
          .select({
            startTime: doctorAvailability.startTime,
            endTime: doctorAvailability.endTime,
          })
          .from(doctorAvailability)
          .where(
            and(
              eq(doctorAvailability.id, sessionId),
              eq(doctorAvailability.doctorId, doctorId),
              eq(doctorAvailability.dayOfWeek, clinicDayOfWeek(date)),
              eq(doctorAvailability.isActive, true)
            )
          )
          .limit(1);
        if (!session) {
          throw new ServiceError(
            "Choose an enabled session on this date.",
            400,
            "INVALID_SESSION"
          );
        }
      }

      const bookingCount = await countBookingsOnDate(tx, doctorId, date, sessionId);
      if (bookingCount > 0) {
        throw new DateHasBookingsError(bookingCount, sessionId ? "session" : "date");
      }

      const [exception] = await tx
        .insert(doctorAvailabilityException)
        .values({
          doctorId,
          exceptionDate: date,
          availabilityId: sessionId,
          reason: reason || null,
        })
        .onConflictDoNothing()
        .returning({
          exceptionDate: doctorAvailabilityException.exceptionDate,
          reason: doctorAvailabilityException.reason,
          sessionId: doctorAvailabilityException.availabilityId,
        });
      if (!exception) {
        throw new ServiceError(
          sessionId
            ? "This session is already blocked."
            : "This date is already blocked.",
          409,
          sessionId ? "SESSION_ALREADY_BLOCKED" : "DATE_ALREADY_BLOCKED"
        );
      }
      return { ...exception, session };
    },
    { isolationLevel: "read committed" }
  );
}

export async function removeAvailabilityException(
  actor: Actor,
  targetUserId: string,
  date: string,
  sessionId?: string
) {
  return db.transaction(
    async (tx) => {
      const doctorId = await getScheduleDoctorId(actor, targetUserId, tx);
      checkExceptionDate(date);
      await tx
        .delete(doctorAvailabilityException)
        .where(
          and(
            eq(doctorAvailabilityException.doctorId, doctorId),
            eq(doctorAvailabilityException.exceptionDate, date),
            sessionId
              ? eq(doctorAvailabilityException.availabilityId, sessionId)
              : isNull(doctorAvailabilityException.availabilityId)
          )
        );
    },
    { isolationLevel: "read committed" }
  );
}
