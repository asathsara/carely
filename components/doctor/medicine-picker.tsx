"use client";

import { Combobox } from "@base-ui/react/combobox";
import { Check, ChevronDown } from "lucide-react";

export type MedicineOption = { value: string; label: string; form: string };

function sameMedicine(option: MedicineOption, selected: MedicineOption) {
  return option.value === selected.value;
}

export function MedicinePicker({
  id,
  options,
  placeholder,
  disabled,
  value,
  error,
  onValueChange,
}: {
  id: string;
  options: MedicineOption[];
  placeholder: string;
  disabled: boolean;
  value: MedicineOption | null;
  error?: string;
  onValueChange: (option: MedicineOption | null) => void;
}) {
  return (
    <Combobox.Root
      items={options}
      name={id}
      disabled={disabled}
      value={value}
      onValueChange={onValueChange}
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
        {error && (
          <p role="alert" className="text-destructive text-xs">
            {error}
          </p>
        )}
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
