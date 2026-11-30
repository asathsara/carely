"use client";

import { useState, type ComponentProps } from "react";
import { Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { SelectField } from "@/components/ui/select";

type TimeInputProps = Omit<
  ComponentProps<typeof Input>,
  | "defaultValue"
  | "endAdornment"
  | "onChange"
  | "pattern"
  | "placeholder"
  | "showLabel"
  | "type"
  | "value"
> & {
  id: string;
  value: string;
  onChange: (value: string) => void;
};

const timePattern = "([01][0-9]|2[0-3]):[0-5][0-9]";
const validTime = new RegExp(`^${timePattern}$`);
const minutes = Array.from({ length: 60 }, (_, index) => {
  const value = String(index).padStart(2, "0");
  return { value, label: value };
});
const hours = minutes.slice(0, 24);

export function TimeInput({
  id,
  label,
  value,
  onChange,
  disabled,
  ...props
}: TimeInputProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("00:00");
  const [hour, minute] = draft.split(":");

  return (
    <Input
      {...props}
      id={id}
      label={label}
      type="text"
      showLabel
      placeholder="HH:MM"
      pattern={timePattern}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      disabled={disabled}
      endAdornment={
        <Popover
          open={open && !disabled}
          onOpenChange={(nextOpen) => {
            if (nextOpen) setDraft(validTime.test(value) ? value : "00:00");
            setOpen(nextOpen);
          }}
        >
          <PopoverTrigger
            aria-label={`Pick ${label.toLowerCase()}`}
            disabled={disabled}
            render={<Button type="button" variant="ghost" size="icon" />}
          >
            <Clock aria-hidden="true" />
          </PopoverTrigger>
          <PopoverContent align="end" className="space-y-3">
            <PopoverTitle className="text-sm font-semibold">{label}</PopoverTitle>
            <div className="grid grid-cols-2 gap-2">
              <SelectField
                id={`${id}-hour`}
                label="Hour"
                items={hours}
                value={hour}
                onValueChange={(value) => {
                  if (value !== null) setDraft(`${value}:${minute}`);
                }}
              />
              <SelectField
                id={`${id}-minute`}
                label="Minute"
                items={minutes}
                value={minute}
                onValueChange={(value) => {
                  if (value !== null) setDraft(`${hour}:${value}`);
                }}
              />
            </div>
            <Button
              type="button"
              size="sm"
              className="w-full"
              onClick={() => {
                onChange(draft);
                setOpen(false);
              }}
            >
              Set time
            </Button>
          </PopoverContent>
        </Popover>
      }
    />
  );
}
