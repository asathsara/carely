"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Combobox } from "@base-ui/react/combobox";
import { Check, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  createPrescriptionSchema,
  type PrescriptionCatalogueResponse,
} from "@/lib/schemas/prescription";

type DraftItem = {
  id: number;
  source: "catalogue" | "outside";
  frequency: string | null;
  showInstructions?: boolean;
};

const frequencies = [
  { value: "Once a day", label: "Once a day" },
  { value: "Twice a day", label: "Twice a day" },
  { value: "3 times a day", label: "3 times a day" },
  { value: "4 times a day", label: "4 times a day" },
  { value: "As needed", label: "As needed" },
  { value: "custom", label: "Custom schedule" },
];

type MedicineOption = { value: string; label: string };

function sameMedicine(option: MedicineOption, selected: MedicineOption) {
  return option.value === selected.value;
}

function MedicinePicker({
  id,
  options,
  placeholder,
  disabled,
}: {
  id: string;
  options: MedicineOption[];
  placeholder: string;
  disabled: boolean;
}) {
  return (
    <Combobox.Root
      items={options}
      name={id}
      disabled={disabled}
      required
      itemToStringLabel={(option) => option.label}
      itemToStringValue={(option) => option.value}
      isItemEqualToValue={sameMedicine}
    >
      <div className="space-y-1.5">
        <label htmlFor={id} className="block text-xs font-semibold">
          Medicine
        </label>
        <Combobox.InputGroup className="bg-card focus-within:border-primary focus-within:ring-ring/10 flex min-h-12 items-center gap-2 rounded-lg border px-3.5 focus-within:ring-2">
          <Combobox.Input
            id={id}
            placeholder={placeholder}
            className="placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
          <Combobox.Trigger
            type="button"
            aria-label="Show medicines"
            className="text-muted-foreground rounded-sm p-1"
          >
            <ChevronDown className="size-4" />
          </Combobox.Trigger>
        </Combobox.InputGroup>
      </div>
      <Combobox.Portal>
        <Combobox.Positioner sideOffset={6} className="z-50">
          <Combobox.Popup className="bg-popover text-popover-foreground w-(--anchor-width) max-w-(--available-width) rounded-xl border p-1 shadow-md">
            <Combobox.Empty className="text-muted-foreground p-3 text-sm">
              No matching medicines
            </Combobox.Empty>
            <Combobox.List className="max-h-(--available-height) overflow-y-auto">
              {(option: MedicineOption) => (
                <Combobox.Item
                  key={option.value}
                  value={option}
                  className="data-highlighted:bg-secondary flex cursor-default items-center justify-between gap-2 rounded-lg p-2.5 text-sm"
                >
                  {option.label}
                  <Combobox.ItemIndicator>
                    <Check className="size-4" />
                  </Combobox.ItemIndicator>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}

export function PrescriptionForm({ encounterId }: { encounterId: string }) {
  const [catalogue, setCatalogue] = useState<PrescriptionCatalogueResponse | null>(null);
  const [catalogueError, setCatalogueError] = useState(false);
  const [items, setItems] = useState<DraftItem[]>([
    { id: 0, source: "catalogue", frequency: null },
  ]);
  const nextItemId = useRef(1);
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [issued, setIssued] = useState(false);
  const catalogueLoading = !catalogue && !catalogueError;
  const needsCatalogue = items.some((item) => item.source === "catalogue");
  const catalogueOptions =
    catalogue?.medicines.map((medicine) => ({
      value: medicine.id,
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

  function updateItem(id: number, changes: Partial<Omit<DraftItem, "id">>) {
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, ...changes } : item))
    );
  }

  async function issue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || (catalogueLoading && needsCatalogue)) return;
    setError("");
    setIssued(false);
    const fields = new FormData(event.currentTarget);
    const payload = {
      items: items.map(({ id, source, frequency }) => {
        const field = (name: string) => String(fields.get(`item-${id}-${name}`) ?? "");
        return {
          ...(source === "catalogue"
            ? { medicineId: field("medicineId") }
            : { medicineName: field("medicineName") }),
          dosage: field("dosage"),
          frequency:
            frequency === "custom" ? field("customFrequency") : (frequency ?? ""),
          durationDays: Number(field("durationDays")),
          quantity: Number(field("quantity")),
          instructions: field("instructions").trim() || undefined,
        };
      }),
    };
    if (
      payload.items.some((item) => item.frequency === "As needed" && !item.instructions)
    ) {
      setError("Enter instructions for each as-needed medicine.");
      return;
    }
    const parsed = createPrescriptionSchema.safeParse(payload);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setError(
        issue.code === "invalid_union"
          ? "Check the medicine and its directions."
          : issue.message
      );
      return;
    }

    submitting.current = true;
    setPending(true);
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
      setItems([{ id: nextItemId.current++, source: "catalogue", frequency: null }]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to issue prescription.");
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <form onSubmit={issue} className="space-y-4 rounded-xl border p-5">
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
      <fieldset disabled={pending} className="space-y-4">
        {items.map(({ id, source, frequency, showInstructions }, index) => {
          const prefix = `item-${id}`;
          const asNeeded = frequency === "As needed";
          return (
            <section
              key={id}
              aria-label={`Medicine ${index + 1}`}
              className="space-y-3 rounded-lg border p-4"
            >
              {source === "catalogue" ? (
                <MedicinePicker
                  id={`${prefix}-medicineId`}
                  placeholder={cataloguePlaceholder}
                  options={catalogueOptions}
                  disabled={pending || catalogueLoading}
                />
              ) : (
                <Input
                  id={`${prefix}-medicineName`}
                  name={`${prefix}-medicineName`}
                  label="Medicine name"
                  showLabel
                  required
                  maxLength={100}
                />
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  updateItem(id, {
                    source: source === "catalogue" ? "outside" : "catalogue",
                  })
                }
              >
                {source === "catalogue"
                  ? "Type medicine name"
                  : "Search the medicine catalogue"}
              </Button>
              <div className="grid gap-3 sm:grid-cols-3">
                <Input
                  id={`${prefix}-dosage`}
                  name={`${prefix}-dosage`}
                  label="Dose each time"
                  showLabel
                  required
                  maxLength={200}
                />
                <SelectField
                  id={`${prefix}-frequency`}
                  label="How often"
                  placeholder="Choose a schedule"
                  items={frequencies}
                  value={frequency}
                  onValueChange={(value) => updateItem(id, { frequency: value })}
                  disabled={pending}
                  required
                />
                <Input
                  id={`${prefix}-durationDays`}
                  name={`${prefix}-durationDays`}
                  label="Duration (days)"
                  showLabel
                  type="number"
                  required
                  min={1}
                  max={365}
                />
              </div>
              {frequency === "custom" && (
                <Input
                  id={`${prefix}-customFrequency`}
                  name={`${prefix}-customFrequency`}
                  label="Custom schedule"
                  showLabel
                  required
                  maxLength={200}
                />
              )}
              <div className="max-w-52">
                <Input
                  id={`${prefix}-quantity`}
                  name={`${prefix}-quantity`}
                  label="Quantity to dispense"
                  showLabel
                  controlSize="compact"
                  type="number"
                  required
                  min={1}
                  max={10000}
                />
              </div>
              {!asNeeded && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-expanded={Boolean(showInstructions)}
                  aria-controls={`${prefix}-instruction-fields`}
                  onClick={() => updateItem(id, { showInstructions: !showInstructions })}
                >
                  {showInstructions
                    ? "Hide additional instructions"
                    : "Additional instructions (optional)"}
                </Button>
              )}
              <div
                id={`${prefix}-instruction-fields`}
                hidden={!asNeeded && !showInstructions}
              >
                <Textarea
                  id={`${prefix}-instructions`}
                  name={`${prefix}-instructions`}
                  label={asNeeded ? "As-needed instructions" : "Additional instructions"}
                  placeholder={asNeeded ? "When to take it and any limits" : undefined}
                  maxLength={1000}
                  rows={2}
                  required={asNeeded}
                />
              </div>
              {items.length > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  aria-label={`Remove medicine ${index + 1}`}
                  onClick={() =>
                    setItems((current) => current.filter((item) => item.id !== id))
                  }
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
            disabled={items.length >= 20 || pending}
            onClick={() => {
              const id = nextItemId.current++;
              setItems((current) => [
                ...current,
                { id, source: "catalogue", frequency: null },
              ]);
            }}
          >
            Add medicine
          </Button>
          <Button
            type="submit"
            disabled={pending || (catalogueLoading && needsCatalogue)}
          >
            {pending ? "Issuing..." : "Issue prescription"}
          </Button>
        </div>
      </fieldset>
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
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
