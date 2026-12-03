import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { VisitPrescriptions } from "@/components/patient/visit-prescriptions";
import { buttonVariants } from "@/components/ui/button";
import { PageTitle, Panel } from "@/components/workspace/workspace-ui";
import { LoadingRows } from "@/components/workspace/loading-skeleton";
import { requireRole } from "@/lib/auth-guard";
import { formatPatientDate, formatSession } from "@/lib/patient-appointments";
import { getPatientVisitSummary } from "@/lib/services/patient-visit";

type VisitParams = Promise<{ id: string }>;

async function PatientVisitSummary({ params }: { params: VisitParams }) {
  const { user } = await requireRole("patient");
  const { id } = await params;
  const visit = await getPatientVisitSummary(id, { userId: user.id, role: user.role });
  if (!visit) notFound();

  return (
    <>
      <PageTitle
        title="Visit summary"
        description={
          `${visit.doctorName} · ${formatPatientDate(visit.date)} · Appointment #${visit.appointmentNo}` +
          (visit.sessionStartTime && visit.sessionEndTime
            ? ` · ${formatSession(visit.sessionStartTime, visit.sessionEndTime)}`
            : "")
        }
        action={
          <Link
            href="/patient/appointments?view=past"
            className={buttonVariants({ variant: "outline" })}
          >
            Back to past appointments
          </Link>
        }
      />
      <div className="space-y-5">
        <Panel title="Doctor’s notes">
          {visit.notes.length ? (
            <ul className="divide-y">
              {visit.notes.map(({ id, content }) => (
                <li
                  key={id}
                  className="py-3 text-sm [overflow-wrap:anywhere] whitespace-pre-wrap first:pt-0 last:pb-0"
                >
                  {content}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground text-sm">
              No doctor’s notes were recorded for this visit.
            </p>
          )}
        </Panel>
        <Panel title="Medicines">
          {visit.prescriptions.length ? (
            <VisitPrescriptions prescriptions={visit.prescriptions} />
          ) : (
            <p className="text-muted-foreground text-sm">
              No prescription was issued for this visit.
            </p>
          )}
        </Panel>
      </div>
    </>
  );
}

export default function PatientVisitSummaryPage({ params }: { params: VisitParams }) {
  return (
    <Suspense fallback={<LoadingRows label="Loading visit summary…" count={2} />}>
      <PatientVisitSummary params={params} />
    </Suspense>
  );
}
