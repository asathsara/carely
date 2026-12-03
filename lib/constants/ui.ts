import type { QueueStatus } from "@/lib/schemas/queue";

export const INLINE_ICON_SIZE = 16;
export const SIDEBAR_ICON_SIZE = 20;

export const queueStatusLabels = {
  waiting: "Awaiting nurse intake",
  intake_done: "Waiting for doctor",
  intake_skipped: "Waiting for doctor",
  with_doctor: "In consultation",
  completed: "Completed",
} satisfies Record<QueueStatus, string>;

const doctorDirections =
  "Wait in the doctor’s waiting area until your appointment number is called.";

export const queueDirections: Partial<Record<QueueStatus, string>> = {
  waiting: "Go to the nurse’s station for your initial checks.",
  intake_done: doctorDirections,
  intake_skipped: doctorDirections,
};
