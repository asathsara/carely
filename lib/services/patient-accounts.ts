import { and, count, desc, eq, ilike, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { session, user } from "@/lib/db/schema/auth";
import { assertActiveActor, type Actor } from "./access-policy";
import { recordAudit } from "./audit";
import { ServiceError } from "./service-error";

const PAGE_SIZE = 25;
export const PATIENT_ACCOUNT_SEARCH_MAX_LENGTH = 254;

export async function listPatientAccounts(
  { q, page }: { q?: string; page?: string },
  actor: Actor
) {
  if (actor.role !== "admin") throw new ServiceError("Forbidden.", 403, "FORBIDDEN");
  await assertActiveActor(actor);

  const query = q?.trim().slice(0, PATIENT_ACCOUNT_SEARCH_MAX_LENGTH) ?? "";
  const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
  const filter = and(
    eq(user.role, "patient"),
    query ? or(ilike(user.name, pattern), ilike(user.email, pattern)) : undefined
  );
  const [{ total }] = await db.select({ total: count() }).from(user).where(filter);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const requestedPage = page && /^\d+$/.test(page) ? Number(page) : 1;
  const currentPage = Math.min(Math.max(1, requestedPage), totalPages);

  const accounts = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      banned: user.banned,
      createdAt: user.createdAt,
    })
    .from(user)
    .where(filter)
    .orderBy(desc(user.createdAt), desc(user.id))
    .limit(PAGE_SIZE)
    .offset((currentPage - 1) * PAGE_SIZE);

  return { accounts, query, currentPage, totalPages };
}

export async function togglePatientAccountStatus(
  userId: string,
  active: boolean,
  actor: Actor
) {
  if (actor.role !== "admin") throw new ServiceError("Forbidden.", 403, "FORBIDDEN");
  await db.transaction(async (tx) => {
    await assertActiveActor(actor, tx);
    const target = and(eq(user.id, userId), eq(user.role, "patient"));
    const [account] = await tx
      .select({ banned: user.banned })
      .from(user)
      .where(target)
      .for("no key update");
    if (!account) {
      throw new ServiceError(
        "Patient account not found.",
        404,
        "PATIENT_ACCOUNT_NOT_FOUND"
      );
    }

    const statusChanged = Boolean(account.banned) !== !active;
    await tx
      .update(user)
      .set({ banned: !active, banExpires: null, banReason: null, updatedAt: new Date() })
      .where(target);
    if (!active) await tx.delete(session).where(eq(session.userId, userId));
    if (statusChanged) {
      await recordAudit(tx, {
        actorId: actor.userId,
        action: active ? "patient_account.enabled" : "patient_account.disabled",
        targetType: "user",
        targetId: userId,
        metadata: { changedFields: ["active"] },
      });
    }
  });
  return { active };
}
