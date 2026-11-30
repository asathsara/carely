"use client";

import { PatientDetailsForm } from "@/components/patient/patient-details-form";
import { StatusBadge } from "@/components/patient/patient-shared";
import type { PatientDetailsSave } from "@/lib/patient-profile";
import type { PatientProfile, PatientProfileUpdate } from "@/lib/schemas/patient-update";

export function PatientProfileForm({
  profile,
  onSave,
}: {
  profile: PatientProfile;
  onSave: (changes: PatientProfileUpdate) => Promise<PatientDetailsSave<PatientProfile>>;
}) {
  return (
    <>
      <div className="bg-carely-surface flex items-center gap-4 rounded-xl border p-4">
        <span className="bg-primary grid size-12 shrink-0 place-items-center rounded-full font-bold text-white">
          {profile.fullName
            .split(/\s+/)
            .filter(Boolean)
            .map((part) => part[0])
            .join("")
            .slice(0, 2)}
        </span>
        <div className="min-w-0">
          <p className="font-bold wrap-break-word">{profile.fullName}</p>
          <p className="text-muted-foreground mt-1 text-xs">
            Patient number {profile.patientNo}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <StatusBadge tone={profile.emailVerified ? "green" : "amber"}>
              {profile.emailVerified ? "Email verified" : "Verification pending"}
            </StatusBadge>
          </div>
        </div>
      </div>
      <section className="mt-6 space-y-5">
        <h2 className="border-b pb-3 font-semibold">Personal &amp; contact details</h2>
        <PatientDetailsForm
          details={profile}
          idPrefix="profile"
          saveLabel="Save profile changes"
          onSave={onSave}
        />
      </section>
    </>
  );
}
