import { z } from "zod";
import { bookAppointmentSchema } from "@/lib/schemas/booking";
import { patientBirthDateSchema, patientPhoneSchema } from "@/lib/schemas/patient-update";
import type { QueueStatus } from "@/lib/schemas/queue";

const optionalText = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .optional()
    .transform((value) => value || undefined);

const optionalPhone = patientPhoneSchema
  .optional()
  .transform((value) => value || undefined);

export const createWalkInPatientSchema = z
  .object({
    fullName: z.string().trim().min(1, "Full name is required").max(120),
    phone: optionalPhone,
    dateOfBirth: patientBirthDateSchema.optional(),
    gender: optionalText(40),
    address: optionalText(240),
    emergencyContactName: optionalText(120),
    emergencyContactPhone: optionalPhone,
    /** A receptionist may continue after reviewing an exact duplicate warning. */
    confirmDuplicate: z.boolean().optional().default(false),
  })
  .strict();

export const patientSearchSchema = z.object({
  q: z.string().trim().min(1, "Enter a patient number, phone number, or name").max(120),
});

export const receptionPatientIdSchema = z.object({ id: z.uuid("Invalid patient ID") });

export const receptionPatientNoSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^PAT-\d{6,19}$/, "Enter a patient number such as PAT-000012.");

export const receptionBookingSchema = bookAppointmentSchema.strict();

export const receptionAppointmentSearchSchema = z.object({
  q: z.string().trim().max(120).default(""),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  doctorId: z.uuid().optional(),
});

export type ReceptionAppointmentSearch = z.infer<typeof receptionAppointmentSearchSchema>;

export type ReceptionAppointment = {
  id: string;
  patientName: string;
  patientNo: string;
  doctorName: string;
  date: string;
  startTime: string | null;
  endTime: string | null;
  appointmentNo: number;
  status: string;
  queueStatus: QueueStatus | null;
  isUpcoming: boolean;
  canCancel: boolean;
};

export type ReceptionPatientAppointmentsResponse = {
  patient: { patientNo: string; fullName: string };
  appointments: ReceptionAppointment[];
};

export type ReceptionAppointmentSearchResponse = {
  date: string;
  appointments: ReceptionAppointment[];
  hasMore: boolean;
};

export type ReceptionAppointmentDoctor = { id: string; name: string };

export type CreateWalkInPatientInput = z.infer<typeof createWalkInPatientSchema>;

export type ReceptionPatientSummary = {
  id: string;
  patientNo: string;
  fullName: string;
  dateOfBirth: string | null;
  phone: string | null;
};

export type ReceptionPatientDetails = ReceptionPatientSummary & {
  gender: string | null;
  address: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  hasPortalAccount: boolean;
};
