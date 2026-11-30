import { describe, expect, it } from "vitest";
import {
  calculateDispenseQuantity,
  formatPrescriptionDose,
} from "@/lib/prescription-quantity";

const directions = {
  form: "Tablet",
  dosage: "1 tablet",
  frequency: "Twice a day",
  durationDays: 3,
};

describe("Prescription quantity", () => {
  it("uses whole matching stock units and a fixed daily schedule", () => {
    expect(calculateDispenseQuantity(directions)).toBe(6);
    expect(
      calculateDispenseQuantity({
        ...directions,
        form: " Capsules ",
        dosage: "2 capsules",
        frequency: "3 times a day",
      })
    ).toBe(18);
  });

  it("uses the displayed dose unit for plain counts and saves the unit in the directions", () => {
    const form = "Film-coated tablet";
    expect(calculateDispenseQuantity({ ...directions, form, dosage: "1" })).toBe(6);
    expect(formatPrescriptionDose("1", form)).toBe("1 tablet");
    expect(formatPrescriptionDose("2", "Hard gelatin capsule")).toBe("2 capsules");
    expect(formatPrescriptionDose("5 mg", form)).toBe("5 mg");
  });

  it.each([
    { frequency: "As needed" },
    { frequency: "custom" },
    { form: undefined },
    { form: "Syrup", dosage: "5 mL" },
    { form: "Capsule" },
    { form: "Pack of tablets", dosage: "1" },
    { dosage: "1 tablet, then reduce to half a tablet" },
    { dosage: "0.5 tablets" },
    { dosage: "5000 tablets" },
    { durationDays: 0 },
    { durationDays: 366 },
  ])("requires a manual quantity for %o", (change) => {
    expect(calculateDispenseQuantity({ ...directions, ...change })).toBeNull();
  });
});
