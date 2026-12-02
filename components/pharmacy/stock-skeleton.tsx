import { Skeleton } from "@/components/ui/skeleton";
import { LoadingSkeleton } from "@/components/workspace/loading-skeleton";

export function StockEditorSkeleton() {
  return (
    <LoadingSkeleton label="Loading medicines…">
      <div className="bg-card space-y-2 rounded-xl border p-4">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-12 w-full sm:h-14" />
      </div>
    </LoadingSkeleton>
  );
}
