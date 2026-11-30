import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type TextareaProps = ComponentProps<"textarea"> & {
  id: string;
  label: string;
};

export function Textarea({ id, label, className, ...props }: TextareaProps) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-foreground block text-xs font-semibold">
        {label}
      </label>
      <textarea
        id={id}
        className={cn(
          "bg-card text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-ring/10 block w-full min-w-0 resize-y rounded-lg border px-3.5 py-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 disabled:opacity-50",
          className
        )}
        {...props}
      />
    </div>
  );
}
