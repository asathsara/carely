import { z } from "zod";
import { colomboNow } from "@/lib/clinic-time";

const optionalText = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .nullable()
    .transform((value) => value || null)
    .optional();

export const patientBirthDateSchema = z.iso
  .date("Enter a valid date of birth.")
  .refine((date) => date >= "0001-01-01", "Enter a valid date of birth.")
  .refine((date) => date <= colomboNow().date, "Date of birth cannot be in the future.");

export const patientPhoneSchema = z
  .string()
  .trim()
  .max(24, "Phone number must be 24 characters or fewer.")
  .refine((value) => {
    if (!value) return true;
    const digits = value.replace(/[^0-9]/g, "").length;
    return /^\+?[0-9 ()-]+$/.test(value) && digits >= 7 && digits <= 15;
  }, "Enter a valid phone number with 7 to 15 digits.");

export const patientGenderSchema = z.enum(
  ["male", "female", "other", "prefer_not_to_say"],
  {
    error: "Select a valid gender.",
  }
);

const optionalPhone = patientPhoneSchema
  .nullable()
  .transform((value) => value || null)
  .optional();

export const patientProfileUpdateSchema = z
  .object({
    fullName: z.string().trim().min(1, "Full name is required.").max(120).optional(),
    phone: optionalPhone,
    dateOfBirth: patientBirthDateSchema.nullable().optional(),
    gender: patientGenderSchema.nullable().optional(),
    address: optionalText(240),
    emergencyContactName: optionalText(120),
    emergencyContactPhone: optionalPhone,
  })
  .strict()
  .refine(
    (value) => Object.values(value).some((field) => field !== undefined),
    "Provide at least one field."
  );

export const receptionistPatientUpdateSchema = patientProfileUpdateSchema;

export type ReceptionistPatientUpdate = z.infer<typeof receptionistPatientUpdateSchema>;
export type PatientProfileUpdate = z.infer<typeof patientProfileUpdateSchema>;

export type PatientProfile = {
  id: string;
  patientNo: string;
  fullName: string;
  dateOfBirth: string | null;
  gender: string | null;
  email: string;
  emailVerified: boolean;
  phone: string | null;
  address: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
};

export type PatientDetails = Pick<PatientProfile, keyof PatientProfileUpdate>;
export type PatientDetailErrors = Partial<Record<keyof PatientDetails, string[]>>;
