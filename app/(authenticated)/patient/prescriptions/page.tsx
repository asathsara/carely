import { Suspense } from "react";
import Link from "next/link";
import { VisitPrescriptions } from "@/components/patient/visit-prescriptions";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { LoadingSkeleton, SkeletonRows } from "@/components/workspace/loading-skeleton";
import { PageTitle, Panel } from "@/components/workspace/workspace-ui";
import { requireRole } from "@/lib/auth-guard";
import { formatPatientDate, visitSummaryHref } from "@/lib/patient-appointments";
import { getPatientPrescriptions } from "@/lib/services/prescription";

const prescriptionCardClassName = "rounded-xl border p-5";

function PrescriptionsSkeleton() {
  return (
    <LoadingSkeleton label="Loading prescriptions…">
      <div className="space-y-5">
        {[0, 1].map((card) => (
          <div key={card} className={`${prescriptionCardClassName} space-y-2`}>
            <Skeleton className="h-6 w-28" />
            <Skeleton className="h-4 w-52 max-w-full" />
            <Skeleton className="h-4 w-36" />
            <SkeletonRows
              count={1}
              className="bg-carely-surface mt-3 rounded-md border-0 p-3"
            />
          </div>
        ))}
      </div>
    </LoadingSkeleton>
  );
}

async function PatientPrescriptions() {
  const { user } = await requireRole("patient");
  const items = await getPatientPrescriptions({ userId: user.id, role: user.role });
  if (!items.length) {
    return (
      <EmptyState
        title="No prescriptions yet"
        description="Your prescriptions will appear here once your doctor issues them."
      />
    );
  }
  const visits = Map.groupBy(items, (item) => item.encounterId);

  return (
    <div className="space-y-5">
      {Array.from(visits, ([id, prescriptions]) => {
        const visit = prescriptions[0];
        return (
          <Panel key={id} title={visit.doctorName}>
            <p className="text-muted-foreground mb-4 text-sm">
              {formatPatientDate(visit.visitDate)} · Appointment #{visit.appointmentNo}
            </p>
            <VisitPrescriptions prescriptions={prescriptions} />
            {visit.hasVisitSummary && (
              <Link
                href={visitSummaryHref(visit.appointmentId)}
                className={buttonVariants({
                  variant: "outline",
                  size: "sm",
                  className: "mt-4",
                })}
              >
                View visit summary
              </Link>
            )}
          </Panel>
        );
      })}
    </div>
  );
}

export default function PatientPrescriptionsPage() {
  return (
    <>
      <PageTitle
        title="Prescriptions"
        description="Review prescriptions issued for your visits."
      />
      <Suspense fallback={<PrescriptionsSkeleton />}>
        <PatientPrescriptions />
      </Suspense>
    </>
  );
}
