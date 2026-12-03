import { z } from "zod";
import type { DoctorAvailability } from "@/lib/db/schema/doctor-availability";

const clinicTimeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a valid time in HH:MM format");

export const availabilitySessionSchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    sessionNo: z.number().int().min(0).max(32767).optional(),
    startTime: clinicTimeSchema,
    endTime: clinicTimeSchema,
    maxPatients: z
      .number("Enter the patient capacity")
      .int("Capacity must be a whole number")
      .min(1, "Capacity must be at least 1")
      .max(32767, "Capacity must be 32,767 or fewer"),
    isActive: z.boolean(),
  })
  .strict()
  .refine((session) => session.endTime > session.startTime, {
    message: "End time must be later than start time",
    path: ["endTime"],
  });

export const saveAvailabilitySchema = z
  .object({
    sessions: z.array(availabilitySessionSchema).min(1),
  })
  .strict()
  .superRefine(({ sessions }, context) => {
    const slots = new Set<string>();
    const activeByDay = new Map<
      number,
      { index: number; start: string; end: string }[]
    >();
    sessions.forEach((session, index) => {
      const { dayOfWeek, sessionNo = 0, isActive, startTime, endTime } = session;
      const key = `${dayOfWeek}:${sessionNo}`;
      if (slots.has(key)) {
        context.addIssue({
          code: "custom",
          message: "This clinic session appears more than once.",
          path: ["sessions", index, "startTime"],
        });
      }
      slots.add(key);
      if (isActive) {
        const day = activeByDay.get(dayOfWeek) ?? [];
        day.push({ index, start: startTime, end: endTime });
        activeByDay.set(dayOfWeek, day);
      }
    });
    for (const day of activeByDay.values()) {
      day.sort((left, right) => left.start.localeCompare(right.start));
      let lastEnd = "";
      for (const { index, start, end } of day) {
        if (start < lastEnd) {
          context.addIssue({
            code: "custom",
            message: "Enabled sessions on the same day cannot overlap.",
            path: ["sessions", index, "startTime"],
          });
        }
        if (end > lastEnd) lastEnd = end;
      }
    }
  });

export type AvailabilitySessionInput = z.infer<typeof availabilitySessionSchema>;
export type SaveAvailabilityInput = z.infer<typeof saveAvailabilitySchema>;

export interface AvailabilityResponse {
  availability: DoctorAvailability[];
}
