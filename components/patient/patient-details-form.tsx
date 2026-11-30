"use client";

import { useState, type FormEvent } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { colomboNow } from "@/lib/clinic-time";
import {
  buildPatientProfilePatch,
  patientDetailsDraft,
  type PatientDetailsDraft,
  type PatientDetailsSave,
} from "@/lib/patient-profile";
import {
  patientGenderSchema,
  patientProfileUpdateSchema,
  type PatientDetailErrors,
  type PatientDetails,
  type PatientProfileUpdate,
} from "@/lib/schemas/patient-update";

const contactFields = [
  {
    key: "phone",
    label: "Phone number",
    type: "tel",
    maxLength: 24,
    autoComplete: "tel",
  },
  {
    key: "address",
    label: "Residential address",
    type: "text",
    maxLength: 240,
    autoComplete: "street-address",
  },
  {
    key: "emergencyContactName",
    label: "Emergency contact name",
    type: "text",
    maxLength: 120,
  },
  {
    key: "emergencyContactPhone",
    label: "Emergency contact phone",
    type: "tel",
    maxLength: 24,
  },
] as const;

const genderLabels = {
  male: "Male",
  female: "Female",
  other: "Other",
  prefer_not_to_say: "Prefer not to say",
};

export function patientGenderLabel(value: string | null) {
  const gender = patientGenderSchema.safeParse(value);
  return gender.success ? genderLabels[gender.data] : value || "Not recorded";
}

export function PatientDetailsForm({
  details,
  idPrefix,
  saveLabel,
  onSave,
  onCancel,
  onPendingChange,
}: {
  details: PatientDetails;
  idPrefix: string;
  saveLabel: string;
  onSave: (changes: PatientProfileUpdate) => Promise<PatientDetailsSave<PatientDetails>>;
  onCancel?: () => void;
  onPendingChange?: (pending: boolean) => void;
}) {
  const [draft, setDraft] = useState(() => patientDetailsDraft(details));
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<PatientDetailErrors>({});
  const [pending, setPending] = useState(false);
  const changes = buildPatientProfilePatch(details, draft);
  const dirty = Object.keys(changes).length > 0;
  const genders = [
    { value: "", label: "Not recorded" },
    ...patientGenderSchema.options.map((value) => ({
      value,
      label: genderLabels[value],
    })),
  ];
  // Older records may contain a label that predates the current options.
  if (draft.gender && !genders.some(({ value }) => value === draft.gender)) {
    genders.push({ value: draft.gender, label: draft.gender });
  }

  function change(field: keyof PatientDetailsDraft, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    setSaved(false);
    setError("");
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !dirty) return;
    setError("");
    setFieldErrors({});
    setSaved(false);
    const parsed = patientProfileUpdateSchema.safeParse(changes);
    if (!parsed.success) {
      setFieldErrors(z.flattenError(parsed.error).fieldErrors);
      return;
    }
    setPending(true);
    onPendingChange?.(true);
    try {
      const result = await onSave(parsed.data);
      if ("error" in result) {
        setError(result.error);
        setFieldErrors(result.fieldErrors ?? {});
        return;
      }
      setDraft(patientDetailsDraft(result.patient));
      setSaved(true);
    } catch {
      setError("Unable to save patient details. Try again.");
    } finally {
      setPending(false);
      onPendingChange?.(false);
    }
  }

  function discard() {
    if (onCancel) {
      onCancel();
      return;
    }
    setDraft(patientDetailsDraft(details));
    setSaved(false);
    setError("");
    setFieldErrors({});
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {saved && (
        <p
          role="status"
          className="bg-carely-success-soft text-carely-success rounded-lg p-3 text-sm"
        >
          Profile saved.
        </p>
      )}
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
      <fieldset disabled={pending} className="grid min-w-0 gap-4 sm:grid-cols-2">
        <Input
          id={`${idPrefix}-full-name`}
          label="Full name"
          showLabel
          autoComplete="name"
          maxLength={120}
          required
          value={draft.fullName}
          error={fieldErrors.fullName?.[0]}
          onChange={(event) => change("fullName", event.target.value)}
        />
        <DatePicker
          id={`${idPrefix}-birth-date`}
          label="Date of birth"
          placeholder="Not recorded"
          maxDate={colomboNow().date}
          disabled={pending}
          value={draft.dateOfBirth}
          error={fieldErrors.dateOfBirth?.[0]}
          onChange={(value) => change("dateOfBirth", value)}
        />
        <div className="space-y-1.5">
          <label htmlFor={`${idPrefix}-gender`} className="block text-xs font-semibold">
            Gender
          </label>
          <Select
            value={draft.gender}
            items={genders}
            disabled={pending}
            onValueChange={(value) => change("gender", value ?? "")}
          >
            <SelectTrigger
              id={`${idPrefix}-gender`}
              aria-invalid={Boolean(fieldErrors.gender?.length)}
              aria-describedby={
                fieldErrors.gender?.length ? `${idPrefix}-gender-error` : undefined
              }
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {genders.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {fieldErrors.gender?.[0] && (
            <p
              id={`${idPrefix}-gender-error`}
              role="alert"
              className="text-destructive text-xs"
            >
              {fieldErrors.gender[0]}
            </p>
          )}
        </div>
        {contactFields.map(({ key, ...field }) => (
          <Input
            key={key}
            id={`${idPrefix}-${key}`}
            {...field}
            showLabel
            value={draft[key]}
            error={fieldErrors[key]?.[0]}
            onChange={(event) => change(key, event.target.value)}
          />
        ))}
      </fieldset>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending || !dirty}>
          {pending ? "Saving…" : saveLabel}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending || (!onCancel && !dirty)}
          onClick={discard}
        >
          {onCancel ? "Cancel" : "Discard changes"}
        </Button>
      </div>
    </form>
  );
}
