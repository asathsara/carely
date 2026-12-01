import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { LoadingSkeleton } from "@/components/workspace/loading-skeleton";

export function AppointmentsSkeleton() {
  return (
    <LoadingSkeleton label="Loading appointments…">
      <div className="@container space-y-4">
        <div className="flex gap-2">
          <Skeleton className="h-11 w-36" />
          <Skeleton className="h-11 w-20" />
        </div>
        <Skeleton className="h-11 w-full" />
        <div className="grid gap-4 @min-[44rem]:grid-cols-2">
          {[0, 1].map((row) => (
            <Card key={row} className="space-y-4 p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <Skeleton className="size-14 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-5 w-40 max-w-full" />
                  <Skeleton className="h-4 w-24 max-w-full" />
                </div>
                <Skeleton className="h-6 w-16 shrink-0 rounded-full" />
              </div>
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-11 w-40 max-w-full" />
            </Card>
          ))}
        </div>
      </div>
    </LoadingSkeleton>
  );
}
