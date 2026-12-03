import { and, asc, eq, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { appointment } from "@/lib/db/schema/appointment";
import { user } from "@/lib/db/schema/auth";
import { clinicalNote } from "@/lib/db/schema/clinical-note";
import { doctor } from "@/lib/db/schema/doctor";
import { encounter } from "@/lib/db/schema/encounter";
import { patient } from "@/lib/db/schema/patient";
import { cancelAppointmentSchema } from "@/lib/schemas/booking";
import { assertActiveActor, type Actor } from "./access-policy";
import { getPatientPrescriptions } from "./prescription";
import { ServiceError } from "./service-error";

export async function getPatientVisitSummary(appointmentId: string, actor: Actor) {
  if (actor.role !== "patient") {
    throw new ServiceError(
      "Only patients can view their visit summaries.",
      403,
      "FORBIDDEN"
    );
  }
  if (!cancelAppointmentSchema.safeParse({ appointmentId }).success) return null;
  await assertActiveActor(actor);

  const [visit] = await db
    .select({
      encounterId: encounter.id,
      date: appointment.appointmentDate,
      appointmentNo: appointment.appointmentNo,
      sessionStartTime: appointment.sessionStartTime,
      sessionEndTime: appointment.sessionEndTime,
      doctorName: user.name,
    })
    .from(encounter)
    .innerJoin(
      appointment,
      and(
        eq(appointment.id, encounter.appointmentId),
        eq(appointment.patientId, encounter.patientId)
      )
    )
    .innerJoin(patient, eq(patient.id, encounter.patientId))
    .innerJoin(doctor, eq(doctor.id, encounter.doctorId))
    .innerJoin(user, eq(user.id, doctor.userId))
    .where(
      and(
        eq(appointment.id, appointmentId),
        eq(patient.userId, actor.userId),
        eq(encounter.status, "completed"),
        ne(appointment.status, "cancelled")
      )
    )
    .limit(1);

  if (!visit) return null;
  const { encounterId, ...summary } = visit;
  const [notes, prescriptions] = await Promise.all([
    db
      .select({ id: clinicalNote.id, content: clinicalNote.content })
      .from(clinicalNote)
      .where(eq(clinicalNote.encounterId, encounterId))
      .orderBy(asc(clinicalNote.createdAt), asc(clinicalNote.id)),
    getPatientPrescriptions(actor, encounterId),
  ]);
  return { ...summary, notes, prescriptions };
}
