import { and, asc, eq, gte, lte, ne, sql } from "drizzle-orm";
import { appointmentActions } from "@/lib/audit/actions/appointment";
import { db } from "@/lib/db";
import { clinicDayOfWeek, colomboNow, isClinicDateOpen } from "@/lib/clinic-time";
import { appointment } from "@/lib/db/schema/appointment";
import { user } from "@/lib/db/schema/auth";
import { doctor } from "@/lib/db/schema/doctor";
import { doctorAvailability } from "@/lib/db/schema/doctor-availability";
import { doctorAvailabilityException } from "@/lib/db/schema/doctor-availability-exception";
import { patient } from "@/lib/db/schema/patient";
import { specialty } from "@/lib/db/schema/specialty";
import { queueEntry } from "@/lib/db/schema/queue-entry";
import {
  bookAppointmentSchema,
  openDatesQuerySchema,
  cancelAppointmentSchema,
  type BookAppointmentParams,
  type BookAppointmentResult,
  type CancelAppointmentParams,
  type OpenDatesResponse,
} from "@/lib/schemas/booking";
import { recordAudit } from "@/lib/services/audit";

export class BookingServiceError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public code: string
  ) {
    super(message);
    this.name = "BookingServiceError";
  }
}

function failure(code: string, error: string, statusCode = 400): BookAppointmentResult {
  return { success: false, code, error, statusCode };
}

function isTokenConflict(error: unknown): boolean {
  // Drizzle wraps the postgres-js error in a query error's cause.
  if (!error || typeof error !== "object") return false;
  if (
    "code" in error &&
    error.code === "23505" &&
    "constraint_name" in error &&
    error.constraint_name === "appointment_session_date_no_unique"
  ) {
    return true;
  }
  return "cause" in error && isTokenConflict(error.cause);
}

/**
 * Called only by trusted server code with an actor derived from the session.
 * Patient callers must resolve/provision their profile before passing patientId.
 * The doctor row serializes booking numbers, duplicate checks and schedule changes.
 */
export async function bookAppointment(
  params: BookAppointmentParams
): Promise<BookAppointmentResult> {
  const input = bookAppointmentSchema.safeParse(params);
  if (!input.success) {
    return failure("INVALID_INPUT", input.error.issues[0].message);
  }

  const actor = params.actor;
  if (!actor || typeof actor.userId !== "string" || !actor.userId.trim()) {
    return failure("UNAUTHORIZED", "A signed-in user is required", 401);
  }
  if (!["patient", "receptionist", "admin"].includes(actor.role)) {
    return failure("FORBIDDEN", "You cannot book appointments", 403);
  }

  const { doctorId, patientId, date, sessionId, expectedSession } = input.data;
  const dayOfWeek = clinicDayOfWeek(date);

  try {
    return await db.transaction(
      async (tx): Promise<BookAppointmentResult> => {
        const [caller] = await tx
          .select({ role: user.role, banned: user.banned })
          .from(user)
          .where(eq(user.id, actor.userId))
          .limit(1);
        if (!caller || caller.banned || caller.role !== actor.role) {
          return failure("FORBIDDEN", "Your account cannot book appointments", 403);
        }

        const [targetPatient] = await tx
          .select({ userId: patient.userId })
          .from(patient)
          .where(eq(patient.id, patientId))
          .limit(1);
        if (actor.role === "patient" && targetPatient?.userId !== actor.userId) {
          return failure("FORBIDDEN", "You can only book your own appointments", 403);
        }
        if (!targetPatient) {
          return failure("PATIENT_NOT_FOUND", "Patient not found", 404);
        }

        const [targetDoctor] = await tx
          .select({
            isActive: doctor.isActive,
            consultationFee: doctor.consultationFee,
            banned: user.banned,
            role: user.role,
          })
          .from(doctor)
          .innerJoin(user, eq(doctor.userId, user.id))
          .where(eq(doctor.id, doctorId))
          .limit(1)
          .for("update", { of: doctor });
        if (!targetDoctor) {
          return failure("DOCTOR_NOT_FOUND", "Doctor not found", 404);
        }
        if (
          !targetDoctor.isActive ||
          targetDoctor.banned ||
          targetDoctor.role !== "doctor"
        ) {
          return failure("DOCTOR_INACTIVE", "Doctor is currently inactive");
        }

        const exceptions = await tx
          .select({ sessionId: doctorAvailabilityException.availabilityId })
          .from(doctorAvailabilityException)
          .where(
            and(
              eq(doctorAvailabilityException.doctorId, doctorId),
              eq(doctorAvailabilityException.exceptionDate, date)
            )
          );
        const blocked = new Set(exceptions.map((exception) => exception.sessionId));
        if (blocked.has(null)) {
          return failure("DATE_BLOCKED", "The doctor is unavailable on this date.", 409);
        }
        if (sessionId && blocked.has(sessionId)) {
          return failure(
            "SESSION_BLOCKED",
            "The doctor is unavailable for this session.",
            409
          );
        }

        const sessions = await tx
          .select()
          .from(doctorAvailability)
          .where(
            and(
              eq(doctorAvailability.doctorId, doctorId),
              eq(doctorAvailability.dayOfWeek, dayOfWeek),
              eq(doctorAvailability.isActive, true),
              sessionId ? eq(doctorAvailability.id, sessionId) : undefined
            )
          );
        const openSessions = sessions.filter((session) => !blocked.has(session.id));
        if (openSessions.length > 1) {
          return failure("SESSION_REQUIRED", "Choose a clinic session for this date.");
        }
        if (sessions.length > 0 && openSessions.length === 0) {
          return failure(
            "SESSION_BLOCKED",
            "The doctor is unavailable for this session.",
            409
          );
        }
        const [availability] = openSessions;
        if (!availability?.isActive) {
          return failure(
            "NO_ACTIVE_SESSION",
            "This clinic session is unavailable. Refresh the schedule and choose a session."
          );
        }
        if (
          expectedSession &&
          (expectedSession.startTime !== availability.startTime ||
            expectedSession.endTime !== availability.endTime)
        ) {
          return failure(
            "SESSION_CHANGED",
            "The clinic hours changed. Choose a session again.",
            409
          );
        }

        // Read the clock after acquiring the lock: a queued request may cross end_time.
        const now = colomboNow();
        if (date < now.date) {
          return failure("PAST_DATE", "Cannot book an appointment in the past");
        }
        if (date === now.date && now.time >= availability.endTime) {
          return failure("SESSION_ENDED", "Today's clinic session has already ended");
        }

        const [totals] = await tx
          .select({
            alreadyBooked: sql<boolean>`count(*) filter (
              where ${appointment.patientId} = ${patientId}
                and ${appointment.availabilityId} = ${availability.id}
                and ${appointment.status} <> 'cancelled'
            ) > 0`,
            activeCount: sql<number>`count(*) filter (
              where ${appointment.availabilityId} = ${availability.id} and ${appointment.status} <> 'cancelled'
            )`.mapWith(Number),
            lastNumber: sql<number>`coalesce(max(${appointment.appointmentNo}) filter (
              where ${appointment.availabilityId} = ${availability.id}
            ), 0)`.mapWith(Number),
          })
          .from(appointment)
          .where(
            and(eq(appointment.doctorId, doctorId), eq(appointment.appointmentDate, date))
          );
        if (totals.alreadyBooked) {
          return failure(
            "APPOINTMENT_ALREADY_BOOKED",
            actor.role === "patient"
              ? "You already have an appointment in this clinic session."
              : "This patient already has an appointment in this clinic session.",
            409
          );
        }
        if (totals.activeCount >= availability.maxPatients) {
          return failure("SESSION_FULL", "Session is fully booked", 409);
        }

        const [created] = await tx
          .insert(appointment)
          .values({
            doctorId,
            patientId,
            appointmentDate: date,
            availabilityId: availability.id,
            sessionStartTime: availability.startTime,
            sessionEndTime: availability.endTime,
            appointmentNo: totals.lastNumber + 1,
            status: "booked",
            source: actor.role === "patient" ? "online" : "reception",
            bookedBy: actor.userId,
            feeAmount: targetDoctor.consultationFee,
          })
          .returning();

        await recordAudit(tx, {
          actorId: actor.userId,
          action: appointmentActions.booked,
          targetType: "appointment",
          targetId: created.id,
          metadata: {},
        });

        return {
          success: true,
          appointment: created,
          appointmentNo: created.appointmentNo,
        };
      },
      { isolationLevel: "read committed" }
    );
  } catch (error) {
    if (isTokenConflict(error)) {
      return failure("TOKEN_CONFLICT", "Token slot conflict, please retry", 409);
    }
    throw error;
  }
}

/** Read-only discovery snapshot. Booking must recheck availability under its lock. */
export async function getOpenDatesForDoctor(
  doctorId: string,
  bookingPatient?: { patientId: string } | { userId: string }
): Promise<OpenDatesResponse> {
  if (!openDatesQuerySchema.safeParse({ doctorId }).success) {
    throw new BookingServiceError("Provide a valid doctorId.", 400, "INVALID_INPUT");
  }

  const [profile] = await db
    .select({
      name: user.name,
      isActive: doctor.isActive,
      banned: user.banned,
      role: user.role,
      specialtyName: specialty.name,
    })
    .from(doctor)
    .innerJoin(user, eq(doctor.userId, user.id))
    .leftJoin(specialty, eq(doctor.specialtyId, specialty.id))
    .where(eq(doctor.id, doctorId))
    .limit(1);
  if (!profile) {
    throw new BookingServiceError("Doctor not found", 404, "DOCTOR_NOT_FOUND");
  }
  if (!profile.isActive || profile.banned || profile.role !== "doctor") {
    throw new BookingServiceError("Doctor is currently inactive", 400, "DOCTOR_INACTIVE");
  }

  const now = colomboNow();
  const start = new Date(`${now.date}T00:00:00.000Z`);
  // Today through today + 13, using UTC arithmetic only on calendar date labels.
  const window = Array.from({ length: 14 }, (_, offset) => {
    const day = new Date(start);
    day.setUTCDate(start.getUTCDate() + offset);
    return { date: day.toISOString().slice(0, 10), dayOfWeek: day.getUTCDay() };
  });
  const bookingWindow = { startDate: window[0].date, endDate: window[13].date };
  const sessions = await db
    .select()
    .from(doctorAvailability)
    .where(
      and(
        eq(doctorAvailability.doctorId, doctorId),
        eq(doctorAvailability.isActive, true)
      )
    )
    .orderBy(asc(doctorAvailability.startTime), asc(doctorAvailability.sessionNo));
  const matchesPatient = !bookingPatient
    ? sql`false`
    : "patientId" in bookingPatient
      ? eq(appointment.patientId, bookingPatient.patientId)
      : eq(
          appointment.patientId,
          db
            .select({ id: patient.id })
            .from(patient)
            .where(eq(patient.userId, bookingPatient.userId))
        );
  const counts = await db
    .select({
      date: appointment.appointmentDate,
      sessionId: appointment.availabilityId,
      bookedCount: sql<number>`count(*)`.mapWith(Number),
      alreadyBooked: sql<boolean>`count(*) filter (where ${matchesPatient}) > 0`,
    })
    .from(appointment)
    .where(
      and(
        eq(appointment.doctorId, doctorId),
        gte(appointment.appointmentDate, bookingWindow.startDate),
        lte(appointment.appointmentDate, bookingWindow.endDate),
        ne(appointment.status, "cancelled")
      )
    )
    .groupBy(appointment.appointmentDate, appointment.availabilityId);

  const exceptions = await db
    .select({
      date: doctorAvailabilityException.exceptionDate,
      sessionId: doctorAvailabilityException.availabilityId,
    })
    .from(doctorAvailabilityException)
    .where(
      and(
        eq(doctorAvailabilityException.doctorId, doctorId),
        gte(doctorAvailabilityException.exceptionDate, bookingWindow.startDate),
        lte(doctorAvailabilityException.exceptionDate, bookingWindow.endDate)
      )
    );
  const exceptionsByDate = Map.groupBy(exceptions, (exception) => exception.date);

  const byWeekday = Map.groupBy(sessions, (session) => session.dayOfWeek);
  const byDate = Map.groupBy(counts, (count) => count.date);
  const dates: OpenDatesResponse["dates"] = [];
  const unavailableDates: OpenDatesResponse["unavailableDates"] = [];
  for (const day of window) {
    const blocked = new Set(
      exceptionsByDate.get(day.date)?.map((exception) => exception.sessionId)
    );
    if (blocked.has(null)) continue;
    const dayCounts = byDate.get(day.date) ?? [];
    const daySessions = byWeekday
      .get(day.dayOfWeek)
      ?.filter((session) => !blocked.has(session.id));
    if (!daySessions?.length) continue;
    const bookedSessionIds = new Set(
      dayCounts.filter((count) => count.alreadyBooked).map((count) => count.sessionId)
    );
    const unbookedSessions = daySessions.filter(
      (session) => !bookedSessionIds.has(session.id)
    );
    const openSessions = unbookedSessions.filter((session) =>
      isClinicDateOpen(day.date, session.endTime, now)
    );
    const bookable = openSessions.flatMap((session) => {
      const bookedCount =
        dayCounts.find((count) => count.sessionId === session.id)?.bookedCount ?? 0;
      const availableCount = session.maxPatients - bookedCount;
      return availableCount > 0
        ? [
            {
              ...day,
              sessionId: session.id,
              startTime: session.startTime,
              endTime: session.endTime,
              maxPatients: session.maxPatients,
              bookedCount,
              availableCount,
            },
          ]
        : [];
    });
    if (bookable.length) dates.push(...bookable);
    else
      unavailableDates.push({
        date: day.date,
        status: openSessions.length
          ? "full"
          : unbookedSessions.length < daySessions.length
            ? "already_booked"
            : "ended",
      });
  }

  return {
    doctorId,
    doctorName: profile.name,
    ...(profile.specialtyName === null ? {} : { specialtyName: profile.specialtyName }),
    bookingWindow,
    unavailableDates,
    dates,
  };
}

export async function cancelAppointment(
  params: CancelAppointmentParams
): Promise<{ success: boolean; error?: string; code?: string; statusCode?: number }> {
  if (!cancelAppointmentSchema.safeParse(params).success) {
    return failure("INVALID_INPUT", "Invalid appointment ID");
  }
  const { actor, appointmentId } = params;
  if (!actor?.userId) return failure("UNAUTHORIZED", "A signed-in user is required", 401);
  if (!["patient", "receptionist", "admin"].includes(actor.role)) {
    return failure("FORBIDDEN", "You cannot cancel appointments", 403);
  }

  return db.transaction(
    async (tx) => {
      const [caller] = await tx
        .select({ role: user.role, banned: user.banned })
        .from(user)
        .where(eq(user.id, actor.userId))
        .limit(1);
      if (!caller || caller.banned || caller.role !== actor.role) {
        return failure("FORBIDDEN", "Your account cannot cancel appointments", 403);
      }
      const [target] = await tx
        .select({
          patientUserId: patient.userId,
        })
        .from(appointment)
        .innerJoin(patient, eq(appointment.patientId, patient.id))
        .where(eq(appointment.id, appointmentId))
        .limit(1);
      if (
        !target ||
        (actor.role === "patient" && target.patientUserId !== actor.userId)
      ) {
        return failure("APPOINTMENT_NOT_FOUND", "Appointment not found", 404);
      }

      const [locked] = await tx
        .select()
        .from(appointment)
        .where(eq(appointment.id, appointmentId))
        .for("update");
      if (!locked) return failure("APPOINTMENT_NOT_FOUND", "Appointment not found", 404);
      if (locked.status === "cancelled") return { success: true };
      const [checkedIn] = await tx
        .select({ id: queueEntry.id })
        .from(queueEntry)
        .where(eq(queueEntry.appointmentId, appointmentId))
        .limit(1);
      if (checkedIn) {
        return failure(
          "APPOINTMENT_CLOSED",
          "This appointment has already been checked in and cannot be cancelled.",
          409
        );
      }
      if (
        locked.status !== "booked" ||
        !isClinicDateOpen(locked.appointmentDate, locked.sessionEndTime, colomboNow())
      ) {
        return failure(
          "APPOINTMENT_CLOSED",
          actor.role === "patient"
            ? "This appointment can no longer be cancelled. Please contact reception."
            : "This appointment can no longer be cancelled.",
          409
        );
      }
      await tx
        .update(appointment)
        .set({ status: "cancelled", cancelledBy: actor.userId, updatedAt: new Date() })
        .where(eq(appointment.id, appointmentId));
      await recordAudit(tx, {
        actorId: actor.userId,
        action: appointmentActions.cancelled,
        targetType: "appointment",
        targetId: appointmentId,
        metadata: { fromStatus: "booked", toStatus: "cancelled" },
      });
      return { success: true };
    },
    { isolationLevel: "read committed" }
  );
}
