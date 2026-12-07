import { z } from "zod";
import { maxDispenseQuantity, maxPrescriptionDays } from "@/lib/prescription-quantity";

export const prescriptionEncounterParamsSchema = z.object({ id: z.uuid() }).strict();
export const prescriptionParamsSchema = z.object({ id: z.uuid() }).strict();

const prescriptionDirectionsSchema = z
  .object({
    dosage: z.string().trim().min(1).max(200),
    frequency: z.string().trim().min(1).max(200),
    durationDays: z.number().int().min(1).max(maxPrescriptionDays),
    quantity: z.number().int().min(1).max(maxDispenseQuantity),
    instructions: z.string().trim().min(1).max(1000).optional(),
  })
  .strict();

const prescriptionItemSchema = z.union([
  prescriptionDirectionsSchema.extend({ medicineId: z.uuid() }),
  prescriptionDirectionsSchema.extend({
    medicineName: z.string().trim().min(1).max(100),
  }),
]);

export const createPrescriptionSchema = z
  .object({ items: z.array(prescriptionItemSchema).min(1).max(20) })
  .strict()
  .superRefine(({ items }, context) => {
    const seen = new Set<string>();
    for (const [index, item] of items.entries()) {
      if (!("medicineId" in item)) continue;
      if (seen.has(item.medicineId)) {
        context.addIssue({
          code: "custom",
          path: ["items", index, "medicineId"],
          message: "Each medicine can appear only once in a prescription.",
        });
      }
      seen.add(item.medicineId);
    }
  });

export type CreatePrescriptionInput = z.infer<typeof createPrescriptionSchema>;
export type CreatedPrescription = {
  id: string;
  encounterId: string;
  doctorId: string;
  status: string;
  createdAt: string;
  itemCount: number;
};
export type CreatePrescriptionResponse = { prescription: CreatedPrescription };
export type PrescriptionCatalogueResponse = {
  medicines: { id: string; name: string; form: string; strength: string }[];
};
export type PrescriptionItemView = {
  id: string;
  medicineId: string | null;
  name: string;
  form: string | null;
  strength: string | null;
  dosage: string;
  frequency: string;
  durationDays: number;
  quantity: number;
  instructions: string | null;
};
export type PrescriptionView = CreatedPrescription & { items: PrescriptionItemView[] };
export type PatientPrescriptionView = PrescriptionView & {
  appointmentId: string;
  doctorName: string;
  visitDate: string;
  appointmentNo: number;
  hasVisitSummary: boolean;
};

export const pharmacyPrescriptionSearchSchema = z.object({
  q: z.string().trim().min(1).max(120),
  page: z.coerce.number().int().min(1).max(10000).default(1),
});

type PharmacyPrescriptionMatch = {
  id: string;
  patientName: string;
  patientNo: string;
  doctorName: string;
  createdAt: string;
  status: string;
};
export type PharmacyPrescriptionSearchResponse = {
  prescriptions: PharmacyPrescriptionMatch[];
  hasMore: boolean;
};

export type DispensingEligibility =
  | { status: "ready" | "dispensed" | "empty" }
  | { status: "insufficient_stock"; shortMedicines: string[] };
export type PharmacistPrescriptionView = PrescriptionView &
  PharmacyPrescriptionMatch & {
    dispensing: DispensingEligibility;
  };
export type PrescriptionResponse = { prescription: PharmacistPrescriptionView };
export type PatientPrescriptionsResponse = { prescriptions: PatientPrescriptionView[] };

const prescriptionFormItemSchema = z
  .object({
    source: z.enum(["catalogue", "outside"]),
    medicineId: z.string(),
    medicineForm: z.string(),
    medicineName: z.string(),
    dosage: z.string(),
    frequency: z.string(),
    customFrequency: z.string(),
    durationDays: z.string(),
    quantity: z.string(),
    quantityEdited: z.boolean(),
    instructions: z.string(),
    showInstructions: z.boolean(),
  })
  .superRefine((item, ctx) => {
    if (item.source === "catalogue") {
      if (!z.uuid().safeParse(item.medicineId).success) {
        ctx.addIssue({
          code: "custom",
          path: ["medicineId"],
          message: "Choose a medicine from the catalogue.",
        });
      }
    } else {
      const name = item.medicineName.trim();
      if (!name) {
        ctx.addIssue({
          code: "custom",
          path: ["medicineName"],
          message: "Enter the medicine name.",
        });
      } else if (name.length > 100) {
        ctx.addIssue({
          code: "custom",
          path: ["medicineName"],
          message: "Medicine name must be 100 characters or fewer.",
        });
      }
    }

    const dosage = item.dosage.trim();
    if (!dosage) {
      ctx.addIssue({
        code: "custom",
        path: ["dosage"],
        message: "Enter the dose each time.",
      });
    } else if (dosage.length > 200) {
      ctx.addIssue({
        code: "custom",
        path: ["dosage"],
        message: "Dose must be 200 characters or fewer.",
      });
    }

    if (!item.frequency) {
      ctx.addIssue({
        code: "custom",
        path: ["frequency"],
        message: "Choose how often to take this medicine.",
      });
    } else if (item.frequency === "custom") {
      const custom = item.customFrequency.trim();
      if (!custom) {
        ctx.addIssue({
          code: "custom",
          path: ["customFrequency"],
          message: "Enter the custom schedule.",
        });
      } else if (custom.length > 200) {
        ctx.addIssue({
          code: "custom",
          path: ["customFrequency"],
          message: "Schedule must be 200 characters or fewer.",
        });
      }
    }

    const duration = Number(item.durationDays);
    if (!item.durationDays.trim() || !Number.isInteger(duration) || duration < 1) {
      ctx.addIssue({
        code: "custom",
        path: ["durationDays"],
        message: "Enter duration in days (at least 1).",
      });
    } else if (duration > maxPrescriptionDays) {
      ctx.addIssue({
        code: "custom",
        path: ["durationDays"],
        message: `Duration cannot exceed ${maxPrescriptionDays} days.`,
      });
    }

    const quantity = Number(item.quantity);
    if (!item.quantity.trim() || !Number.isInteger(quantity) || quantity < 1) {
      ctx.addIssue({
        code: "custom",
        path: ["quantity"],
        message: "Enter quantity to dispense (at least 1).",
      });
    } else if (quantity > maxDispenseQuantity) {
      ctx.addIssue({
        code: "custom",
        path: ["quantity"],
        message: `Quantity cannot exceed ${maxDispenseQuantity}.`,
      });
    }

    const instructions = item.instructions.trim();
    if (item.frequency === "As needed" && !instructions) {
      ctx.addIssue({
        code: "custom",
        path: ["instructions"],
        message: "Enter instructions for each as-needed medicine.",
      });
    } else if (instructions.length > 1000) {
      ctx.addIssue({
        code: "custom",
        path: ["instructions"],
        message: "Instructions must be 1000 characters or fewer.",
      });
    }
  });

export const prescriptionFormSchema = z
  .object({
    items: z.array(prescriptionFormItemSchema).min(1).max(20),
  })
  .superRefine(({ items }, ctx) => {
    const seen = new Set<string>();
    for (const [index, item] of items.entries()) {
      if (item.source !== "catalogue" || !item.medicineId) continue;
      if (seen.has(item.medicineId)) {
        ctx.addIssue({
          code: "custom",
          path: ["items", index, "medicineId"],
          message: "Each medicine can appear only once in a prescription.",
        });
      }
      seen.add(item.medicineId);
    }
  });

export type PrescriptionFormValues = z.infer<typeof prescriptionFormSchema>;
export type PrescriptionFormItem = PrescriptionFormValues["items"][number];

export function emptyPrescriptionFormItem(): PrescriptionFormItem {
  return {
    source: "catalogue",
    medicineId: "",
    medicineForm: "",
    medicineName: "",
    dosage: "",
    frequency: "",
    customFrequency: "",
    durationDays: "",
    quantity: "",
    quantityEdited: false,
    instructions: "",
    showInstructions: false,
  };
}
