import {
  type PatientDetails,
  type PatientDetailErrors,
  type PatientProfileUpdate,
} from "@/lib/schemas/patient-update";

const patientDetailFields = [
  "fullName",
  "dateOfBirth",
  "gender",
  "phone",
  "address",
  "emergencyContactName",
  "emergencyContactPhone",
] as const;
export type PatientDetailsDraft = Record<(typeof patientDetailFields)[number], string>;

export function patientDetailsDraft(profile: PatientDetails): PatientDetailsDraft {
  return {
    fullName: profile.fullName,
    dateOfBirth: profile.dateOfBirth ?? "",
    gender: profile.gender ?? "",
    phone: profile.phone ?? "",
    address: profile.address ?? "",
    emergencyContactName: profile.emergencyContactName ?? "",
    emergencyContactPhone: profile.emergencyContactPhone ?? "",
  };
}

export function buildPatientProfilePatch(
  profile: PatientDetails,
  draft: PatientDetailsDraft
) {
  const changes: Partial<Record<keyof PatientDetailsDraft, string | null>> = {};
  for (const field of patientDetailFields) {
    const value = draft[field].trim();
    if (value !== (profile[field]?.trim() ?? "")) {
      changes[field] = field === "fullName" ? value : value || null;
    }
  }
  return changes;
}

export type PatientDetailsSave<T> =
  { patient: T } | { error: string; fieldErrors?: PatientDetailErrors };

export async function savePatientDetails<T>(
  url: string,
  changes: PatientProfileUpdate
): Promise<PatientDetailsSave<T>> {
  const response = await fetch(url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(changes),
  });
  const data: {
    patient?: T;
    error?: string;
    fieldErrors?: PatientDetailErrors;
  } | null = await response.json().catch(() => null);
  if (response.ok && data?.patient) return { patient: data.patient };
  return {
    error: data?.error ?? "Unable to save patient details.",
    fieldErrors: data?.fieldErrors,
  };
}
