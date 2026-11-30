import type { ComponentProps } from "react";
import { Input } from "@/components/ui/input";

type TimeInputProps = Omit<
  ComponentProps<typeof Input>,
  "type" | "showLabel" | "placeholder" | "pattern"
>;

export function TimeInput(props: TimeInputProps) {
  return (
    <Input
      {...props}
      type="text"
      showLabel
      placeholder="HH:MM"
      pattern="([01][0-9]|2[0-3]):[0-5][0-9]"
    />
  );
}
