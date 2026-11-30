import { eq, sql } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/lib/db";
import { patientActions } from "@/lib/audit/actions/patient";
import { user } from "@/lib/db/schema/auth";
import { patient, type Patient } from "@/lib/db/schema/patient";
import type {
  PatientProfile,
  PatientProfileUpdate,
  ReceptionistPatientUpdate,
} from "@/lib/schemas/patient-update";
import {
  assertActiveActor,
  canViewPatientAdmin,
  type Actor,
} from "@/lib/services/access-policy";
import { recordAudit } from "@/lib/services/audit";
import { ServiceError } from "@/lib/services/service-error";

export async function getOrCreatePatientForUser(userId: string): Promise<Patient> {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(patient)
      .where(eq(patient.userId, userId))
      .limit(1);

    if (existing) return existing;

    const [userRecord] = await tx
      .select({ name: user.name })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);

    const fullName = userRecord?.name || "Patient";

    const seqResult = await tx.execute<{ seq: string }>(
      sql`SELECT nextval('patient_no_seq')::text as seq`
    );
    const rawSeq = seqResult[0]?.seq || "1";
    const patientNo = `PAT-${String(rawSeq).padStart(6, "0")}`;

    const [created] = await tx
      .insert(patient)
      .values({
        userId,
        patientNo,
        fullName,
      })
      .onConflictDoNothing({ target: patient.userId })
      .returning();

    if (!created) {
      // Concurrent request already inserted it; retrieve existing.
      const [concurrent] = await tx
        .select()
        .from(patient)
        .where(eq(patient.userId, userId))
        .limit(1);

      return concurrent;
    }

    await recordAudit(tx, {
      actorId: userId,
      action: patientActions.registered,
      targetType: "patient",
      targetId: created.id,
      metadata: {},
    });

    return created;
  });
}

export const getPortalPatient = cache(getOrCreatePatientForUser);

type PatientAuditField =
  | "fullName"
  | "phone"
  | "dateOfBirth"
  | "gender"
  | "address"
  | "emergencyContactName"
  | "emergencyContactPhone";

function changedFields<T extends Record<string, unknown>>(
  record: Patient,
  values: T
): PatientAuditField[] {
  return Object.entries(values)
    .filter(
      ([key, value]) => value !== undefined && record[key as keyof Patient] !== value
    )
    .map(([key]) => key as PatientAuditField);
}

async function updatePatient(
  patientId: string,
  values: ReceptionistPatientUpdate | PatientProfileUpdate,
  actor: Actor
) {
  return db.transaction(async (tx) => {
    if (!(await canViewPatientAdmin(actor, patientId, tx))) {
      throw new ServiceError("Patient not found.", 404, "NOT_FOUND");
    }
    const [current] = await tx
      .select()
      .from(patient)
      .where(eq(patient.id, patientId))
      .for("update");
    if (!current) throw new ServiceError("Patient not found.", 404, "NOT_FOUND");
    const fields = changedFields(current, values);
    if (fields.length === 0) return current;
    const [updated] = await tx
      .update(patient)
      .set(values)
      .where(eq(patient.id, patientId))
      .returning();
    await recordAudit(tx, {
      actorId: actor.userId,
      action: patientActions.updated,
      targetType: "patient",
      targetId: patientId,
      metadata: { changedFields: fields },
    });
    return updated;
  });
}

export async function updatePatientByReceptionist(
  patientId: string,
  values: ReceptionistPatientUpdate,
  actor: Actor
) {
  if (actor.role !== "receptionist")
    throw new ServiceError("Forbidden.", 403, "FORBIDDEN");
  return updatePatient(patientId, values, actor);
}

export async function updateOwnPatientProfile(
  values: PatientProfileUpdate,
  actor: Actor
) {
  if (actor.role !== "patient") throw new ServiceError("Forbidden.", 403, "FORBIDDEN");
  const [profile] = await db
    .select({ id: patient.id })
    .from(patient)
    .where(eq(patient.userId, actor.userId))
    .limit(1);
  if (!profile) throw new ServiceError("Patient not found.", 404, "NOT_FOUND");
  return updatePatient(profile.id, values, actor);
}

export async function getOwnPatientProfile(actor: Actor): Promise<PatientProfile> {
  if (actor.role !== "patient") throw new ServiceError("Forbidden.", 403, "FORBIDDEN");
  await assertActiveActor(actor);
  await getPortalPatient(actor.userId);
  const [profile] = await db
    .select({
      id: patient.id,
      patientNo: patient.patientNo,
      fullName: patient.fullName,
      dateOfBirth: patient.dateOfBirth,
      gender: patient.gender,
      email: user.email,
      emailVerified: user.emailVerified,
      phone: patient.phone,
      address: patient.address,
      emergencyContactName: patient.emergencyContactName,
      emergencyContactPhone: patient.emergencyContactPhone,
    })
    .from(patient)
    .innerJoin(user, eq(patient.userId, user.id))
    .where(eq(patient.userId, actor.userId))
    .limit(1);
  if (!profile) throw new ServiceError("Patient not found.", 404, "NOT_FOUND");
  return profile;
}
