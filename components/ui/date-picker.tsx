"use client";

import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { TZDate, useDayPicker, type DropdownProps } from "react-day-picker";
import { enGB } from "react-day-picker/locale";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { colomboNow } from "@/lib/clinic-time";
import { formatPatientDate } from "@/lib/patient-appointments";
import { cn } from "@/lib/utils";

function calendarDate(date: string) {
  return new TZDate(`${date}T00:00:00Z`, "UTC");
}

function CalendarSelect({
  unit,
  value,
  options = [],
  disabled,
  "aria-label": label,
}: DropdownProps & { unit: "month" | "year" }) {
  const { months, goToMonth } = useDayPicker();

  return (
    <Select
      value={typeof value === "number" ? value : null}
      items={options}
      disabled={disabled}
      onValueChange={(nextValue) => {
        if (nextValue === null) return;
        const month = new TZDate(months[0].date, "UTC");
        month.setUTCDate(1);
        if (unit === "month") month.setUTCMonth(nextValue);
        else month.setUTCFullYear(nextValue);
        goToMonth(month);
      }}
    >
      <SelectTrigger aria-label={label} className="min-h-10 gap-2 px-2.5 sm:min-h-10">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function CalendarMonthSelect(props: DropdownProps) {
  return <CalendarSelect {...props} unit="month" />;
}

function CalendarYearSelect(props: DropdownProps) {
  return <CalendarSelect {...props} unit="year" />;
}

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
  const today = calendarDate(todayKey);
  const latest = maxDate ? calendarDate(maxDate) : undefined;
  const selected = value ? calendarDate(value) : undefined;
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
            startMonth={calendarDate(`${String(firstYear).padStart(4, "0")}-01-01`)}
            endMonth={latest}
            disabled={latest ? { after: latest } : undefined}
            components={{
              MonthsDropdown: CalendarMonthSelect,
              YearsDropdown: CalendarYearSelect,
            }}
            classNames={{
              month_caption: "mb-2 flex justify-center",
              dropdowns: "grid w-full grid-cols-[minmax(0,1fr)_5.5rem] gap-2",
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
