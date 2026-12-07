import { and, countDistinct, eq, inArray, ne, sql } from "drizzle-orm";
import { colomboNow } from "@/lib/clinic-time";
import { db } from "@/lib/db";
import { appointment } from "@/lib/db/schema/appointment";
import { user } from "@/lib/db/schema/auth";
import { doctor } from "@/lib/db/schema/doctor";
import { doctorAvailability } from "@/lib/db/schema/doctor-availability";
import { queueEntry } from "@/lib/db/schema/queue-entry";
import { staffRoleEnum } from "@/lib/schemas/staff";
import { assertActiveActor, type Actor } from "./access-policy";
import { queryAuditLog } from "./audit-query";
import { ServiceError } from "./service-error";

function portalSignups(date: string, period: "week" | "month") {
  // Better Auth writes Dates through Drizzle, which stores their UTC clock time.
  const start = sql`date_trunc(${period}, ${date}::timestamp)`;
  const end = sql`${start} + ${`1 ${period}`}::interval`;
  return sql<number>`count(*) filter (where
    ${user.role} = 'patient'
    and ${user.createdAt} >= (${start} at time zone 'Asia/Colombo') at time zone 'UTC'
    and ${user.createdAt} < ((${end}) at time zone 'Asia/Colombo') at time zone 'UTC'
  )`.mapWith(Number);
}

export async function getAdminOverview(actor: Actor) {
  if (actor.role !== "admin") throw new ServiceError("Forbidden.", 403, "FORBIDDEN");
  const date = colomboNow().date;
  const dayOfWeek = new Date(`${date}T00:00:00Z`).getUTCDay();
  const activeAccount = sql`coalesce(${user.banned}, false) = false`;
  const [, [userMetrics], [doctors], [queues], { entries }] = await Promise.all([
    assertActiveActor(actor),
    db
      .select({
        staffCount:
          sql<number>`count(*) filter (where ${inArray(user.role, staffRoleEnum.options)} and ${activeAccount})`.mapWith(
            Number
          ),
        total:
          sql<number>`count(*) filter (where ${eq(user.role, "patient")})`.mapWith(
            Number
          ),
        thisWeek: portalSignups(date, "week"),
        thisMonth: portalSignups(date, "month"),
        unverified:
          sql<number>`count(*) filter (where ${eq(user.role, "patient")} and ${user.emailVerified} = false)`.mapWith(
            Number
          ),
      })
      .from(user),
    db
      .select({ total: countDistinct(doctor.id) })
      .from(doctor)
      .innerJoin(user, eq(doctor.userId, user.id))
      .innerJoin(doctorAvailability, eq(doctorAvailability.doctorId, doctor.id))
      .where(
        and(
          eq(user.role, "doctor"),
          eq(doctor.isActive, true),
          eq(doctorAvailability.isActive, true),
          eq(doctorAvailability.dayOfWeek, dayOfWeek),
          activeAccount
        )
      ),
    db
      .select({ total: countDistinct(appointment.doctorId) })
      .from(queueEntry)
      .innerJoin(appointment, eq(queueEntry.appointmentId, appointment.id))
      .where(
        and(
          eq(appointment.appointmentDate, date),
          eq(appointment.status, "booked"),
          ne(queueEntry.status, "completed")
        )
      ),
    queryAuditLog({ pageSize: "5", includeTotal: false }),
  ]);
  return {
    staffCount: userMetrics.staffCount,
    scheduledDoctors: doctors.total,
    openQueues: queues.total,
    patientAccounts: {
      total: userMetrics.total,
      thisWeek: userMetrics.thisWeek,
      thisMonth: userMetrics.thisMonth,
      unverified: userMetrics.unverified,
    },
    entries,
  };
}
