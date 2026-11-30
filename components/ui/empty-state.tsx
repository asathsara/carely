import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function EmptyState({
  title,
  description,
  action,
  compact = false,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "bg-carely-surface rounded-xl border border-dashed px-4 text-center",
        compact ? "py-4" : "py-8 sm:py-12"
      )}
    >
      <div role="status">
        <p className={cn("font-semibold", compact ? "text-sm" : "text-lg")}>{title}</p>
        {description && (
          <div className="text-muted-foreground mx-auto mt-1 max-w-md text-sm">
            {description}
          </div>
        )}
      </div>
      {action && <div className={compact ? "mt-3" : "mt-4"}>{action}</div>}
    </div>
  );
}
