import { and, asc, DrizzleQueryError, eq, sql } from "drizzle-orm";
import postgres from "postgres";
import { adminConfigActions } from "@/lib/audit/actions/admin-config";
import { db } from "@/lib/db";
import type { DbTransaction } from "@/lib/db/types";
import { specialty } from "@/lib/db/schema/specialty";
import { visitReason } from "@/lib/db/schema/visit-reason";
import { doctor } from "@/lib/db/schema/doctor";
import { user } from "@/lib/db/schema/auth";
import { assertActiveActor, type Actor } from "@/lib/services/access-policy";
import { recordAudit } from "@/lib/services/audit";
import { ServiceError } from "@/lib/services/service-error";
import { getOpenDatesForDoctor } from "@/lib/services/booking";

type VisitReasonInput = { name: string; specialtyId: string };

function requireAdmin(actor: Actor) {
  if (actor.role !== "admin") throw new ServiceError("Forbidden.", 403, "FORBIDDEN");
}

function handleVisitReasonWriteError(error: unknown): never {
  const cause = error instanceof DrizzleQueryError ? error.cause : error;
  if (
    cause instanceof postgres.PostgresError &&
    cause.code === "23505" &&
    cause.constraint_name === "visit_reason_name_unique"
  ) {
    throw new ServiceError(
      "A visit reason with this name already exists.",
      409,
      "VISIT_REASON_NAME_TAKEN"
    );
  }
  throw error;
}

async function ensureSpecialty(specialtyId: string, tx: DbTransaction) {
  const [selected] = await tx
    .select({ name: specialty.name })
    .from(specialty)
    .where(eq(specialty.id, specialtyId))
    .for("key share");
  if (!selected)
    throw new ServiceError("Specialty not found.", 404, "SPECIALTY_NOT_FOUND");
  return selected;
}

export async function listVisitReasons() {
  return db
    .select({
      id: visitReason.id,
      name: visitReason.name,
      specialtyId: specialty.id,
      specialtyName: specialty.name,
    })
    .from(visitReason)
    .innerJoin(specialty, eq(visitReason.specialtyId, specialty.id))
    .orderBy(asc(visitReason.name));
}

export async function listPatientVisitReasons() {
  return db
    .select({
      id: visitReason.id,
      name: visitReason.name,
      specialtyId: visitReason.specialtyId,
      specialtyName: specialty.name,
    })
    .from(visitReason)
    .innerJoin(specialty, eq(visitReason.specialtyId, specialty.id))
    .where(eq(visitReason.isActive, true))
    .orderBy(asc(visitReason.name));
}

export async function findDoctorsForReason(reasonId: string) {
  const [reason] = await db
    .select({ specialtyId: visitReason.specialtyId })
    .from(visitReason)
    .where(and(eq(visitReason.id, reasonId), eq(visitReason.isActive, true)))
    .limit(1);
  if (!reason) throw new ServiceError("Visit reason not found.", 404, "REASON_NOT_FOUND");

  const doctors = await db
    .select({
      id: doctor.id,
      name: user.name,
      specialtyName: specialty.name,
      consultationFee: doctor.consultationFee,
    })
    .from(doctor)
    .innerJoin(user, eq(doctor.userId, user.id))
    .innerJoin(specialty, eq(doctor.specialtyId, specialty.id))
    .where(
      and(
        eq(doctor.specialtyId, reason.specialtyId),
        eq(doctor.isActive, true),
        eq(user.role, "doctor"),
        sql`coalesce(${user.banned}, false) = false`
      )
    );

  const withDates = await Promise.all(
    doctors.map(async (doctor) => ({
      doctor,
      dates: await getOpenDatesForDoctor(doctor.id),
    }))
  );
  return withDates
    .sort((left, right) => {
      const leftDate = left.dates.dates[0]?.date ?? "9999-12-31";
      const rightDate = right.dates.dates[0]?.date ?? "9999-12-31";
      return (
        leftDate.localeCompare(rightDate) ||
        left.doctor.name.localeCompare(right.doctor.name)
      );
    })
    .map(({ doctor }) => doctor);
}

export async function createVisitReason(input: VisitReasonInput, actor: Actor) {
  requireAdmin(actor);
  return db.transaction(async (tx) => {
    await assertActiveActor(actor, tx);
    const selectedSpecialty = await ensureSpecialty(input.specialtyId, tx);
    const [created] = await tx
      .insert(visitReason)
      .values(input)
      .returning()
      .catch(handleVisitReasonWriteError);
    await recordAudit(tx, {
      actorId: actor.userId,
      action: adminConfigActions.visitReasonCreated,
      targetType: "visit_reason",
      targetId: created.id,
    });
    return { ...created, specialtyName: selectedSpecialty.name };
  });
}

export async function updateVisitReason(
  id: string,
  input: VisitReasonInput,
  actor: Actor
) {
  requireAdmin(actor);
  return db.transaction(async (tx) => {
    await assertActiveActor(actor, tx);
    const selectedSpecialty = await ensureSpecialty(input.specialtyId, tx);
    const [current] = await tx
      .select()
      .from(visitReason)
      .where(eq(visitReason.id, id))
      .for("update");
    if (!current) throw new ServiceError("Visit reason not found.", 404, "NOT_FOUND");
    const [updated] = await tx
      .update(visitReason)
      .set(input)
      .where(eq(visitReason.id, id))
      .returning()
      .catch(handleVisitReasonWriteError);
    const changedFields: Array<"name" | "specialtyId"> = [
      ...(current.name === input.name ? [] : (["name"] as const)),
      ...(current.specialtyId === input.specialtyId ? [] : (["specialtyId"] as const)),
    ];
    if (changedFields.length) {
      await recordAudit(tx, {
        actorId: actor.userId,
        action: adminConfigActions.visitReasonUpdated,
        targetType: "visit_reason",
        targetId: id,
        metadata: { changedFields },
      });
    }
    return { ...updated, specialtyName: selectedSpecialty.name };
  });
}

export async function deleteVisitReason(id: string, actor: Actor) {
  requireAdmin(actor);
  return db.transaction(async (tx) => {
    await assertActiveActor(actor, tx);
    const [deleted] = await tx
      .delete(visitReason)
      .where(eq(visitReason.id, id))
      .returning({ id: visitReason.id });
    if (!deleted) throw new ServiceError("Visit reason not found.", 404, "NOT_FOUND");
  });
}
