"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { writePharmacy } from "./pharmacy-api";
import type { MedicineStockView } from "@/lib/schemas/pharmacy";

export function StockItemForm({
  medicine,
  today,
  onSaved,
}: {
  medicine: MedicineStockView;
  today: string;
  onSaved: () => void;
}) {
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [expiryDate, setExpiryDate] = useState("");
  const [expiryError, setExpiryError] = useState("");
  const expiryTrigger = useRef<HTMLButtonElement>(null);
  const disabled = pending || !medicine.isActive;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    setError("");
    setMessage("");
    if (!expiryDate || expiryDate < today) {
      setExpiryError(
        expiryDate ? "Expiry date must be today or later." : "Select an expiry date."
      );
      expiryTrigger.current?.focus();
      return;
    }
    setExpiryError("");
    const form = event.currentTarget;
    const data = new FormData(form);
    setPending(true);
    try {
      await writePharmacy(`/api/pharmacy/medicines/${medicine.id}/batches`, "POST", {
        batchNo: String(data.get("batchNo")).trim(),
        expiryDate,
        quantity: Number(data.get("quantity")),
      });
      form.reset();
      setExpiryDate("");
      setMessage("Stock batch received.");
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to receive stock.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      {!medicine.isActive && (
        <p role="status" className="text-sm">
          Activate this medicine in the catalogue before receiving stock.
        </p>
      )}
      <fieldset disabled={disabled} className="grid gap-4 sm:grid-cols-2">
        <Input
          id="stock-batch"
          name="batchNo"
          label="Batch number"
          showLabel
          required
          maxLength={80}
        />
        <DatePicker
          id="stock-expiry"
          ref={expiryTrigger}
          label="Expiry date (required)"
          minDate={today}
          value={expiryDate}
          error={expiryError}
          disabled={disabled}
          onChange={(value) => {
            setExpiryDate(value);
            setExpiryError("");
          }}
        />
        <Input
          id="stock-quantity"
          name="quantity"
          label="Quantity received"
          showLabel
          type="number"
          min={0}
          max={2147483647}
          step={1}
          required
        />
        <div className="self-end">
          <Button type="submit" disabled={disabled}>
            {pending ? "Receiving..." : "Receive batch"}
          </Button>
        </div>
      </fieldset>
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="text-primary text-sm">
          {message}
        </p>
      )}
    </form>
  );
}
