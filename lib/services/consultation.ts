import { and, asc, eq, isNull, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { appointment } from "@/lib/db/schema/appointment";
import { encounter } from "@/lib/db/schema/encounter";
import { queueEntry } from "@/lib/db/schema/queue-entry";
import { clinicalNote } from "@/lib/db/schema/clinical-note";
import { doctor } from "@/lib/db/schema/doctor";
import { patient } from "@/lib/db/schema/patient";
import { consultationActions } from "@/lib/audit/actions/consultation";
import { colomboNow } from "@/lib/clinic-time";
import {
  openConsultationParamsSchema,
  completeConsultationParamsSchema,
  type OpenedConsultation,
  type CompletedConsultation,
  type DoctorConsultationQueueResponse,
} from "@/lib/schemas/consultation";
import { isConsultationReady } from "@/lib/schemas/queue";
import { assertActiveActor, isTreatingDoctor, type Actor } from "./access-policy";
import { recordAudit } from "./audit";
import { transitionQueueEntry } from "./queue";
import { assertEncounterWritable } from "./encounter";
import { ServiceError } from "./service-error";

export async function getDoctorConsultationQueue(
  actor: Actor
): Promise<DoctorConsultationQueueResponse> {
  if (actor.role !== "doctor") throw new ServiceError("Forbidden.", 403, "FORBIDDEN");
  await assertActiveActor(actor);
  const [profile] = await db
    .select({ id: doctor.id })
    .from(doctor)
    .where(and(eq(doctor.userId, actor.userId), eq(doctor.isActive, true)))
    .limit(1);
  if (!profile)
    throw new ServiceError("Doctor profile is unavailable.", 404, "NOT_FOUND");
  const { date } = colomboNow();
  const rows = await db
    .select({
      queueEntryId: queueEntry.id,
      encounterId: encounter.id,
      appointmentNo: appointment.appointmentNo,
      sessionStartTime: appointment.sessionStartTime,
      sessionEndTime: appointment.sessionEndTime,
      status: queueEntry.status,
      checkedInAt: queueEntry.checkedInAt,
      hasClinicalNote: sql<boolean>`exists (select 1 from ${clinicalNote} where ${clinicalNote.encounterId} = ${encounter.id})`,
      patientId: patient.id,
      patientNo: patient.patientNo,
      patientName: patient.fullName,
    })
    .from(queueEntry)
    .innerJoin(appointment, eq(queueEntry.appointmentId, appointment.id))
    .innerJoin(encounter, eq(encounter.appointmentId, appointment.id))
    .innerJoin(patient, eq(patient.id, appointment.patientId))
    .where(
      and(
        eq(appointment.doctorId, profile.id),
        eq(appointment.appointmentDate, date),
        ne(appointment.status, "cancelled")
      )
    )
    .orderBy(asc(queueEntry.checkedInAt), asc(queueEntry.id));
  return {
    date,
    entries: rows.map(({ patientId, patientNo, patientName, checkedInAt, ...row }) => ({
      ...row,
      checkedInAt: checkedInAt.toISOString(),
      patient: { id: patientId, patientNo, fullName: patientName },
    })),
  };
}

export async function openConsultation(input: {
  entryId: string;
  actor: Actor;
}): Promise<OpenedConsultation> {
  if (input.actor.role !== "doctor") {
    throw new ServiceError("Only doctors can open consultations.", 403, "FORBIDDEN");
  }
  if (!openConsultationParamsSchema.safeParse({ entryId: input.entryId }).success) {
    throw new ServiceError("Invalid queue entry identifier.", 400, "INVALID_ID");
  }

  return db.transaction(async (tx) => {
    await assertActiveActor(input.actor, tx);
    const [reference] = await tx
      .select({ appointmentId: queueEntry.appointmentId })
      .from(queueEntry)
      .where(eq(queueEntry.id, input.entryId))
      .limit(1);
    if (!reference) throw new ServiceError("Queue entry not found.", 404, "NOT_FOUND");

    // Resolve the parent without locking the queue, then lock appointment -> encounter -> queue.
    const [booking] = await tx
      .select()
      .from(appointment)
      .where(eq(appointment.id, reference.appointmentId))
      .for("update");
    if (!booking || !(await isTreatingDoctor(input.actor.userId, booking.id, tx))) {
      throw new ServiceError("Queue entry not found.", 404, "NOT_FOUND");
    }
    if (booking.status !== "booked" || booking.appointmentDate !== colomboNow().date) {
      throw new ServiceError(
        "Only today's booked appointments can open a consultation.",
        409,
        "APPOINTMENT_CLOSED"
      );
    }
    const [visit] = await tx
      .select()
      .from(encounter)
      .where(eq(encounter.appointmentId, booking.id))
      .for("update");
    if (!visit) {
      throw new ServiceError(
        "The checked-in encounter is missing.",
        409,
        "CHECK_IN_REQUIRED"
      );
    }
    if (visit.status === "completed" || visit.endedAt !== null) {
      throw new ServiceError("The encounter is completed.", 409, "ENCOUNTER_COMPLETED");
    }
    const [entry] = await tx
      .select({ id: queueEntry.id, status: queueEntry.status })
      .from(queueEntry)
      .where(eq(queueEntry.id, input.entryId))
      .for("update");
    if (!entry) throw new ServiceError("Queue entry not found.", 404, "NOT_FOUND");
    if (!isConsultationReady(entry.status)) {
      throw new ServiceError(
        "This visit is not ready for consultation.",
        409,
        "INVALID_WORKFLOW_STATE"
      );
    }

    const opened = await transitionQueueEntry(
      { entryId: entry.id, from: entry.status, to: "with_doctor", actor: input.actor },
      tx
    );
    if (!opened.calledAt) throw new Error("Consultation opening timestamp is missing.");
    await recordAudit(tx, {
      actorId: input.actor.userId,
      action: consultationActions.opened,
      targetType: "encounter",
      targetId: visit.id,
      metadata: { fromStatus: entry.status, toStatus: "with_doctor" },
    });
    return {
      encounterId: visit.id,
      queueEntryId: opened.id,
      status: "with_doctor",
      calledAt: opened.calledAt.toISOString(),
    };
  });
}

export async function completeConsultation(input: {
  encounterId: string;
  actor: Actor;
}): Promise<CompletedConsultation> {
  if (input.actor.role !== "doctor") {
    throw new ServiceError("Only doctors can complete consultations.", 403, "FORBIDDEN");
  }
  if (!completeConsultationParamsSchema.safeParse({ id: input.encounterId }).success) {
    throw new ServiceError("Invalid encounter identifier.", 400, "INVALID_ID");
  }

  return db.transaction(async (tx) => {
    // Holds appointment -> encounter locks, shared with all clinical writers.
    const visit = await assertEncounterWritable(input.encounterId, input.actor, tx);
    const [entry] = await tx
      .select({ id: queueEntry.id })
      .from(queueEntry)
      .where(eq(queueEntry.appointmentId, visit.appointmentId))
      .limit(1);
    if (!entry) {
      throw new ServiceError(
        "The visit is not with the doctor.",
        409,
        "INVALID_WORKFLOW_STATE"
      );
    }
    const [note] = await tx
      .select({ id: clinicalNote.id })
      .from(clinicalNote)
      .where(eq(clinicalNote.encounterId, visit.id))
      .limit(1);
    if (!note) {
      throw new ServiceError(
        "Record a clinical note before completing the consultation.",
        409,
        "CLINICAL_NOTE_REQUIRED"
      );
    }

    const endedAt = new Date();
    const [completed] = await tx
      .update(encounter)
      .set({ status: "completed", endedAt })
      .where(
        and(
          eq(encounter.id, visit.id),
          eq(encounter.status, "in_progress"),
          isNull(encounter.endedAt)
        )
      )
      .returning({ id: encounter.id });
    if (!completed) {
      throw new ServiceError(
        "The encounter has changed state.",
        409,
        "ENCOUNTER_STATE_CONFLICT"
      );
    }
    await transitionQueueEntry(
      { entryId: entry.id, from: "with_doctor", to: "completed", actor: input.actor },
      tx
    );
    await tx
      .update(appointment)
      .set({ status: "completed", updatedAt: endedAt })
      .where(eq(appointment.id, visit.appointmentId));
    await recordAudit(tx, {
      actorId: input.actor.userId,
      action: consultationActions.completed,
      targetType: "encounter",
      targetId: visit.id,
      metadata: { fromStatus: "with_doctor", toStatus: "completed" },
    });
    return {
      encounterId: visit.id,
      queueEntryId: entry.id,
      status: "completed",
      endedAt: endedAt.toISOString(),
    };
  });
}
