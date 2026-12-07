"use client";

import { useEffect, useRef, useState } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MedicinePicker, type MedicineOption } from "@/components/doctor/medicine-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  calculateDispenseQuantity,
  fixedPrescriptionSchedules,
  formatPrescriptionDose,
  getCountedDoseUnit,
  maxDispenseQuantity,
  maxPrescriptionDays,
} from "@/lib/prescription-quantity";
import {
  createPrescriptionSchema,
  emptyPrescriptionFormItem,
  prescriptionFormSchema,
  type PrescriptionCatalogueResponse,
  type PrescriptionFormItem,
  type PrescriptionFormValues,
} from "@/lib/schemas/prescription";

const frequencies = [
  ...fixedPrescriptionSchedules.map(({ value }) => ({ value, label: value })),
  { value: "As needed", label: "As needed" },
  { value: "custom", label: "Custom schedule" },
];

export function PrescriptionForm({ encounterId }: { encounterId: string }) {
  const [catalogue, setCatalogue] = useState<PrescriptionCatalogueResponse | null>(null);
  const [catalogueError, setCatalogueError] = useState(false);
  const submitting = useRef(false);
  const [serverError, setServerError] = useState("");
  const [issued, setIssued] = useState(false);

  const {
    register,
    control,
    watch,
    setValue,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PrescriptionFormValues>({
    resolver: zodResolver(prescriptionFormSchema),
    defaultValues: { items: [emptyPrescriptionFormItem()] },
  });
  const { fields, append, remove } = useFieldArray({ control, name: "items" });
  const watchedItems = watch("items");

  const catalogueLoading = !catalogue && !catalogueError;
  const needsCatalogue = watchedItems.some((item) => item.source === "catalogue");
  const catalogueOptions: MedicineOption[] =
    catalogue?.medicines.map((medicine) => ({
      value: medicine.id,
      form: medicine.form,
      label: `${medicine.name} · ${medicine.strength} · ${medicine.form}`,
    })) ?? [];
  let cataloguePlaceholder = "Search by name or strength";
  if (catalogueLoading) cataloguePlaceholder = "Loading the medicine catalogue…";
  else if (catalogueError) cataloguePlaceholder = "Catalogue unavailable";
  else if (!catalogueOptions.length)
    cataloguePlaceholder = "No catalogue medicines available";

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/doctor/medicines", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load the catalogue.");
        const result: PrescriptionCatalogueResponse = await response.json();
        setCatalogue(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setCatalogueError(true);
      });
    return () => controller.abort();
  }, []);

  function syncCalculatedQuantity(index: number, overrides?: Partial<PrescriptionFormItem>) {
    const current = { ...watchedItems[index], ...overrides };
    if (current.quantityEdited) return;
    const calculated = calculateDispenseQuantity({
      form: current.source === "catalogue" ? current.medicineForm : undefined,
      dosage: current.dosage,
      frequency: current.frequency || null,
      durationDays: Number(current.durationDays),
    });
    setValue(`items.${index}.quantity`, calculated !== null ? String(calculated) : "", {
      shouldValidate: false,
    });
  }

  async function onSubmit(values: PrescriptionFormValues) {
    if (submitting.current || (catalogueLoading && needsCatalogue)) return;
    setServerError("");
    setIssued(false);

    const payload = {
      items: values.items.map((item) => ({
        ...(item.source === "catalogue"
          ? { medicineId: item.medicineId }
          : { medicineName: item.medicineName.trim() }),
        dosage: formatPrescriptionDose(
          item.dosage,
          item.source === "catalogue" ? item.medicineForm : undefined
        ),
        frequency:
          item.frequency === "custom" ? item.customFrequency.trim() : item.frequency,
        durationDays: Number(item.durationDays),
        quantity: Number(item.quantity),
        instructions: item.instructions.trim() || undefined,
      })),
    };

    const parsed = createPrescriptionSchema.safeParse(payload);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setServerError(
        issue.code === "invalid_union"
          ? "Check the medicine and its directions."
          : issue.message
      );
      return;
    }

    submitting.current = true;
    try {
      const response = await fetch(
        `/api/encounters/${encodeURIComponent(encounterId)}/prescriptions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed.data),
        }
      );
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || "Unable to issue prescription.");
      }
      setIssued(true);
      reset({ items: [emptyPrescriptionFormItem()] });
    } catch (cause) {
      setServerError(
        cause instanceof Error ? cause.message : "Unable to issue prescription."
      );
    } finally {
      submitting.current = false;
    }
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-4 rounded-xl border p-5"
    >
      <h2 className="font-semibold">Issue prescription</h2>
      {catalogueLoading && needsCatalogue && (
        <p role="status" className="sr-only">
          Loading the medicine catalogue…
        </p>
      )}
      {catalogueError && (
        <p role="status" className="text-muted-foreground text-sm">
          The medicine catalogue could not load. You can still type a medicine name.
        </p>
      )}
      <fieldset disabled={isSubmitting} className="space-y-4">
        {fields.map((field, index) => {
          const item = watchedItems[index] ?? emptyPrescriptionFormItem();
          const itemErrors = errors.items?.[index];
          const prefix = `item-${field.id}`;
          const asNeeded = item.frequency === "As needed";
          const selectedMedicine =
            catalogueOptions.find((option) => option.value === item.medicineId) ?? null;
          const doseUnit =
            item.source === "catalogue"
              ? getCountedDoseUnit(item.medicineForm)
              : null;
          const calculatedQuantity = calculateDispenseQuantity({
            form: item.source === "catalogue" ? item.medicineForm : undefined,
            dosage: item.dosage,
            frequency: item.frequency || null,
            durationDays: Number(item.durationDays),
          });

          return (
            <section
              key={field.id}
              aria-label={`Medicine ${index + 1}`}
              className="space-y-3 rounded-lg border p-4"
            >
              {item.source === "catalogue" ? (
                <Controller
                  control={control}
                  name={`items.${index}.medicineId`}
                  render={() => (
                    <MedicinePicker
                      id={`${prefix}-medicineId`}
                      placeholder={cataloguePlaceholder}
                      options={catalogueOptions}
                      value={selectedMedicine}
                      error={itemErrors?.medicineId?.message}
                      onValueChange={(selected) => {
                        const medicineId = selected?.value ?? "";
                        const medicineForm = selected?.form ?? "";
                        setValue(`items.${index}.medicineId`, medicineId, {
                          shouldValidate: true,
                        });
                        setValue(`items.${index}.medicineForm`, medicineForm);
                        setValue(`items.${index}.quantityEdited`, false);
                        syncCalculatedQuantity(index, {
                          medicineId,
                          medicineForm,
                          quantityEdited: false,
                        });
                      }}
                      disabled={isSubmitting || catalogueLoading}
                    />
                  )}
                />
              ) : (
                <Input
                  id={`${prefix}-medicineName`}
                  label="Medicine name"
                  showLabel
                  maxLength={100}
                  error={itemErrors?.medicineName?.message}
                  {...register(`items.${index}.medicineName`)}
                />
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  const nextSource =
                    item.source === "catalogue" ? "outside" : "catalogue";
                  setValue(`items.${index}.source`, nextSource);
                  setValue(`items.${index}.medicineId`, "");
                  setValue(`items.${index}.medicineForm`, "");
                  setValue(`items.${index}.medicineName`, "");
                  setValue(`items.${index}.quantityEdited`, false);
                  syncCalculatedQuantity(index, {
                    source: nextSource,
                    medicineId: "",
                    medicineForm: "",
                    quantityEdited: false,
                  });
                }}
              >
                {item.source === "catalogue"
                  ? "Type medicine name"
                  : "Search the medicine catalogue"}
              </Button>
              <div className="grid gap-3 sm:grid-cols-3">
                <Input
                  id={`${prefix}-dosage`}
                  label={doseUnit ? `Dose each time (${doseUnit}s)` : "Dose each time"}
                  placeholder={doseUnit ? "e.g. 1" : "e.g. 1 tablet"}
                  showLabel
                  maxLength={200}
                  error={itemErrors?.dosage?.message}
                  {...register(`items.${index}.dosage`, {
                    onChange: (event) => {
                      setValue(`items.${index}.quantityEdited`, false);
                      syncCalculatedQuantity(index, {
                        dosage: event.target.value,
                        quantityEdited: false,
                      });
                    },
                  })}
                />
                <div className="space-y-1.5">
                  <Controller
                    control={control}
                    name={`items.${index}.frequency`}
                    render={({ field: frequencyField }) => (
                      <SelectField
                        id={`${prefix}-frequency`}
                        label="How often"
                        placeholder="Choose a schedule"
                        items={frequencies}
                        value={frequencyField.value || null}
                        onValueChange={(value) => {
                          const nextFrequency = value ?? "";
                          frequencyField.onChange(nextFrequency);
                          setValue(`items.${index}.quantityEdited`, false);
                          syncCalculatedQuantity(index, {
                            frequency: nextFrequency,
                            quantityEdited: false,
                          });
                        }}
                        disabled={isSubmitting}
                      />
                    )}
                  />
                  {itemErrors?.frequency?.message && (
                    <p role="alert" className="text-destructive text-xs">
                      {itemErrors.frequency.message}
                    </p>
                  )}
                </div>
                <Input
                  id={`${prefix}-durationDays`}
                  label="Duration (days)"
                  showLabel
                  type="number"
                  min={1}
                  max={maxPrescriptionDays}
                  error={itemErrors?.durationDays?.message}
                  {...register(`items.${index}.durationDays`, {
                    onChange: (event) => {
                      setValue(`items.${index}.quantityEdited`, false);
                      syncCalculatedQuantity(index, {
                        durationDays: event.target.value,
                        quantityEdited: false,
                      });
                    },
                  })}
                />
              </div>
              {item.frequency === "custom" && (
                <Input
                  id={`${prefix}-customFrequency`}
                  label="Custom schedule"
                  showLabel
                  maxLength={200}
                  error={itemErrors?.customFrequency?.message}
                  {...register(`items.${index}.customFrequency`)}
                />
              )}
              <div className="max-w-52">
                <Input
                  id={`${prefix}-quantity`}
                  label="Quantity to dispense"
                  showLabel
                  controlSize="compact"
                  type="number"
                  min={1}
                  max={maxDispenseQuantity}
                  aria-describedby={`${prefix}-quantity-help`}
                  error={itemErrors?.quantity?.message}
                  {...register(`items.${index}.quantity`, {
                    onChange: () => setValue(`items.${index}.quantityEdited`, true),
                  })}
                />
                <p
                  id={`${prefix}-quantity-help`}
                  className="text-muted-foreground mt-1 text-xs"
                >
                  {!item.quantityEdited && calculatedQuantity !== null
                    ? "Calculated from the directions. You can edit the total."
                    : "Enter the total if the directions can’t be calculated."}
                </p>
              </div>
              {!asNeeded && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-expanded={Boolean(item.showInstructions)}
                  aria-controls={`${prefix}-instruction-fields`}
                  onClick={() =>
                    setValue(`items.${index}.showInstructions`, !item.showInstructions)
                  }
                >
                  {item.showInstructions
                    ? "Hide additional instructions"
                    : "Additional instructions (optional)"}
                </Button>
              )}
              <div
                id={`${prefix}-instruction-fields`}
                hidden={!asNeeded && !item.showInstructions}
                className="space-y-1.5"
              >
                <Textarea
                  id={`${prefix}-instructions`}
                  label={asNeeded ? "As-needed instructions" : "Additional instructions"}
                  placeholder={asNeeded ? "When to take it and any limits" : undefined}
                  maxLength={1000}
                  rows={2}
                  {...register(`items.${index}.instructions`)}
                />
                {itemErrors?.instructions?.message && (
                  <p role="alert" className="text-destructive text-xs">
                    {itemErrors.instructions.message}
                  </p>
                )}
              </div>
              {fields.length > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  aria-label={`Remove medicine ${index + 1}`}
                  onClick={() => remove(index)}
                >
                  Remove
                </Button>
              )}
            </section>
          );
        })}
        <div className="flex flex-wrap gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={fields.length >= 20 || isSubmitting}
            onClick={() => append(emptyPrescriptionFormItem())}
          >
            Add medicine
          </Button>
          <Button
            type="submit"
            disabled={isSubmitting || (catalogueLoading && needsCatalogue)}
          >
            {isSubmitting ? "Issuing..." : "Issue prescription"}
          </Button>
        </div>
      </fieldset>
      {serverError && (
        <p role="alert" className="text-destructive text-sm">
          {serverError}
        </p>
      )}
      {issued && (
        <p role="status" className="text-sm">
          Prescription issued.
        </p>
      )}
    </form>
  );
}
