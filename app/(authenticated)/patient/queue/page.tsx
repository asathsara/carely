import { CalendarDays } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { QueueStatus } from "@/components/patient/queue-status";
import { buttonVariants } from "@/components/ui/button";
import { PageTitle } from "@/components/workspace/workspace-ui";
import { LoadingRows } from "@/components/workspace/loading-skeleton";
import { getHospitalContact } from "@/lib/services/settings";
import { requireRole } from "@/lib/auth-guard";
import { getPatientAppointments } from "@/lib/services/patient-booking";
export const metadata: Metadata = { title: "Live Queue" };
async function PatientQueueContent() {
  const session = await requireRole("patient");
  const [appointments, hospital] = await Promise.all([
    getPatientAppointments(session.user.id),
    getHospitalContact(),
  ]);
  return (
    <div className="space-y-4">
      <QueueStatus appointment={appointments.find((item) => item.isUpcoming)} />
      <p className="bg-carely-surface text-muted-foreground rounded-lg border px-4 py-3 text-sm">
        Contact reception if you miss your turn or need help checking in.
        {hospital.phone && (
          <a
            className="text-primary ml-2 inline-block font-semibold underline-offset-4 hover:underline"
            href={"tel:" + hospital.phone.replace(/[^+0-9]/g, "")}
          >
            {hospital.phone}
          </a>
        )}
      </p>
    </div>
  );
}

export default function PatientQueuePage() {
  return (
    <div className="max-w-3xl">
      <PageTitle
        title="Live queue"
        description="See your check-in status and where to go next."
        action={
          <Link
            href="/patient/appointments"
            className={buttonVariants({ variant: "outline" })}
          >
            <CalendarDays aria-hidden="true" />
            My appointments
          </Link>
        }
      />
      <Suspense fallback={<LoadingRows label="Loading your visit…" count={2} />}>
        <PatientQueueContent />
      </Suspense>
    </div>
  );
}
