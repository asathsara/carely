import { z } from "zod";
import type { DbTransaction } from "@/lib/db/types";
import type { QueueEntry } from "@/lib/db/schema/queue-entry";
import type { Actor } from "@/lib/services/access-policy";

export const queueStatusSchema = z.enum([
  "waiting",
  "intake_done",
  "intake_skipped",
  "with_doctor",
  "completed",
]);
export type QueueStatus = z.infer<typeof queueStatusSchema>;
export const checkInAppointmentSchema = z
  .object({
    appointmentId: z.uuid(),
    destination: z.enum(["nurse", "doctor"]).optional(),
  })
  .strict();
export type CheckInRequest = z.infer<typeof checkInAppointmentSchema>;
export const queueQuerySchema = z
  .object({ doctorId: z.uuid(), date: z.string().date() })
  .strict();
export const transitionQueueEntrySchema = z
  .object({
    entryId: z.uuid(),
    from: queueStatusSchema,
    to: queueStatusSchema,
  })
  .strict();

// Mutations supplied a transaction MUST reuse it, including their audit write.
export type CheckInAppointment = (
  input: CheckInRequest & { actor: Actor },
  tx?: DbTransaction
) => Promise<QueueEntry>;
export type TransitionQueueEntry = (
  input: {
    entryId: string;
    from: QueueStatus;
    to: QueueStatus;
    actor: Actor;
  },
  tx?: DbTransaction
) => Promise<QueueEntry>;
// Deferred: the ERD has no manual sort-order column. Do not implement by changing
// checkedInAt or appointmentNo. This reserves the contract for an approved ERD change.
export type ReorderQueue = (
  input: {
    entryId: string;
    beforeEntryId: string | null;
    actor: Actor;
  },
  tx?: DbTransaction
) => Promise<QueueEntry>;

export function isConsultationReady(status: QueueStatus) {
  return status === "intake_done" || status === "intake_skipped";
}

export function isAllowedQueueTransition(
  from: QueueStatus,
  to: QueueStatus,
  role: string
) {
  return (
    (from === "waiting" && to === "intake_done" && role === "nurse") ||
    (isConsultationReady(from) && to === "with_doctor" && role === "doctor") ||
    (from === "with_doctor" && to === "completed" && role === "doctor")
  );
}

export type PatientQueueStatusResponse = {
  entry: {
    status: QueueStatus;
    position: number | null;
    appointmentId: string;
    doctorName: string;
    appointmentNo: number;
    date: string;
  } | null;
};
