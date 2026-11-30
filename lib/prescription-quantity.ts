export const fixedPrescriptionSchedules = [
  { value: "Once a day", timesPerDay: 1 },
  { value: "Twice a day", timesPerDay: 2 },
  { value: "3 times a day", timesPerDay: 3 },
  { value: "4 times a day", timesPerDay: 4 },
];

export const maxPrescriptionDays = 365;
export const maxDispenseQuantity = 10000;

type CountedDoseUnit = "tablet" | "capsule";
const wholeDose = /^[1-9]\d*$/;

export function getCountedDoseUnit(form?: string): CountedDoseUnit | null {
  const value =
    form
      ?.trim()
      .toLowerCase()
      .replace(/[-\s]+/g, " ") ?? "";
  if (/^(?:(?:film coated|chewable) )?tablets?$/.test(value)) return "tablet";
  if (/^(?:(?:hard|soft)(?: gelatin)? )?capsules?$/.test(value)) return "capsule";
  return null;
}

export function formatPrescriptionDose(dosage: string, form?: string) {
  const unit = getCountedDoseUnit(form);
  const value = dosage.trim();
  if (!unit || !wholeDose.test(value)) return value;
  return `${value} ${unit}${value === "1" ? "" : "s"}`;
}

export function calculateDispenseQuantity({
  form,
  dosage,
  frequency,
  durationDays,
}: {
  form?: string;
  dosage: string;
  frequency: string | null;
  durationDays: number;
}) {
  const stockUnit = getCountedDoseUnit(form);
  const dose = /^([1-9]\d*)\s+(tablet|capsule)s?$/i.exec(
    formatPrescriptionDose(dosage, form)
  );
  const schedule = fixedPrescriptionSchedules.find(({ value }) => value === frequency);
  if (
    !stockUnit ||
    !dose ||
    stockUnit !== dose[2].toLowerCase() ||
    !schedule ||
    !Number.isInteger(durationDays) ||
    durationDays < 1 ||
    durationDays > maxPrescriptionDays
  ) {
    return null;
  }

  const total = Number(dose[1]) * schedule.timesPerDay * durationDays;
  return total <= maxDispenseQuantity ? total : null;
}
