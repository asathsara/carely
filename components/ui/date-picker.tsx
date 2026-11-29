"use client";

import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { enGB } from "react-day-picker/locale";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { colomboNow } from "@/lib/clinic-time";
import { formatPatientDate } from "@/lib/patient-appointments";
import { cn } from "@/lib/utils";

export function DatePicker({
  id,
  name,
  label,
  placeholder = "Select a date",
  maxDate,
  value,
  onChange,
  disabled,
  error,
}: {
  id: string;
  name?: string;
  label: string;
  placeholder?: string;
  maxDate?: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  error?: string;
}) {
  const [open, setOpen] = useState(false);
  const todayKey = colomboNow().date;
  const today = new Date(`${todayKey}T00:00:00Z`);
  const latest = maxDate ? new Date(`${maxDate}T00:00:00Z`) : undefined;
  const selected = value ? new Date(`${value}T00:00:00Z`) : undefined;
  const firstYear = Math.min(
    today.getUTCFullYear() - 120,
    selected?.getUTCFullYear() ?? Infinity
  );
  const display = value ? formatPatientDate(value) : placeholder;

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-semibold">
        {label}
      </label>
      {name && <input type="hidden" name={name} value={value} />}
      <Popover open={open && !disabled} onOpenChange={setOpen}>
        <PopoverTrigger
          id={id}
          aria-label={`${label}, ${display}`}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          disabled={disabled}
          render={
            <Button
              type="button"
              variant="outline"
              className={cn(
                "min-h-12 w-full justify-start px-3.5 sm:min-h-14",
                error && "border-destructive"
              )}
            />
          }
        >
          <CalendarDays aria-hidden="true" className="size-4" />
          {display}
        </PopoverTrigger>
        <PopoverContent align="start">
          <PopoverTitle className="sr-only">{label}</PopoverTitle>
          <Calendar
            mode="single"
            required
            captionLayout="dropdown"
            hideNavigation
            locale={enGB}
            timeZone="UTC"
            today={today}
            defaultMonth={
              selected && (!maxDate || value <= maxDate) ? selected : (latest ?? today)
            }
            selected={selected}
            startMonth={new Date(`${String(firstYear).padStart(4, "0")}-01-01T00:00:00Z`)}
            endMonth={latest}
            disabled={latest ? { after: latest } : undefined}
            classNames={{
              month_caption: "mb-2 flex justify-center",
              dropdowns: "flex flex-wrap gap-2",
              dropdown: "bg-card rounded-md border px-2 py-1.5 text-sm",
              caption_label: "hidden",
            }}
            onSelect={(day) => {
              onChange(day.toISOString().slice(0, 10));
              setOpen(false);
            }}
          />
          {value && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
            >
              Clear date
            </Button>
          )}
        </PopoverContent>
      </Popover>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-destructive text-xs">
          {error}
        </p>
      )}
    </div>
  );
}
