import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PatientProgressTimeline } from "@/components/doctor/patient-progress-timeline";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageTitle, Panel } from "@/components/workspace/workspace-ui";
import { LoadingRows } from "@/components/workspace/loading-skeleton";
import { requireRole } from "@/lib/auth-guard";
import { doctorPatientHistoryParamsSchema } from "@/lib/schemas/record-review";
import { getPatientHistory, listDoctorPatients } from "@/lib/services/record-review";
import { ServiceError } from "@/lib/services/service-error";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Patients" };
export const instant = false;

type DoctorPatientsProps = {
  searchParams: Promise<{
    q?: string | string[];
    page?: string | string[];
    patient?: string | string[];
  }>;
};

async function DoctorPatients({ searchParams }: DoctorPatientsProps) {
  const { user } = await requireRole("doctor");
  const params = await searchParams;
  const search = typeof params.q === "string" ? params.q.trim().slice(0, 120) : "";
  const pageNumber = typeof params.page === "string" ? Number(params.page) : 1;
  const page =
    Number.isInteger(pageNumber) && pageNumber >= 1 && pageNumber <= 10_000
      ? pageNumber
      : 1;
  const actor = { userId: user.id, role: user.role };
  const selection = doctorPatientHistoryParamsSchema.safeParse({
    patientId: params.patient,
  });
  const [list, history] = await Promise.all([
    listDoctorPatients({ actor, search, page }),
    selection.success
      ? getPatientHistory({ actor, patientId: selection.data.patientId }).catch(
          (error: unknown) => {
            if (error instanceof ServiceError && error.statusCode === 404) return null;
            throw error;
          }
        )
      : null,
  ]);

  function pageHref(nextPage: number, patientId?: string) {
    const query = new URLSearchParams({ q: search, page: String(nextPage) });
    if (patientId) query.set("patient", patientId);
    return `/doctor/patients?${query}`;
  }

  return (
    <>
      <form action="/doctor/patients" className="mb-5 flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <Input
            id="doctor-patient-search"
            name="q"
            label="Find patient"
            showLabel
            placeholder="Patient name or number"
            defaultValue={search}
            maxLength={120}
          />
        </div>
        <Button type="submit">Search</Button>
      </form>
      <div className="grid items-start gap-6 lg:grid-cols-3">
        <Panel title="Patients in your care" className="min-w-0">
          {list.patients.length === 0 && (
            <EmptyState
              compact
              title={
                page > 1
                  ? "No patients on this page"
                  : search
                    ? "No patients match your search"
                    : "No patients in your care yet"
              }
              action={
                search && (
                  <Link
                    href="/doctor/patients"
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    Clear search
                  </Link>
                )
              }
            />
          )}
          <div className="space-y-2">
            {list.patients.map((patient) => (
              <Link
                key={patient.id}
                href={pageHref(page, patient.id)}
                aria-current={history?.patientId === patient.id ? "page" : undefined}
                className={cn(
                  "block rounded-xl p-3 text-sm",
                  history?.patientId === patient.id
                    ? "bg-secondary"
                    : "bg-carely-surface hover:bg-secondary/60"
                )}
              >
                <span className="block font-semibold">{patient.fullName}</span>
                <span className="text-muted-foreground">{patient.patientNo}</span>
              </Link>
            ))}
          </div>
          {(page > 1 || list.hasMore) && (
            <div className="mt-4 flex items-center justify-between gap-2">
              {page > 1 && (
                <Link
                  href={pageHref(page - 1)}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Previous
                </Link>
              )}
              <span className="text-muted-foreground text-xs">Page {page}</span>
              {list.hasMore && (
                <Link
                  href={pageHref(page + 1)}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Next
                </Link>
              )}
            </div>
          )}
        </Panel>
        <Panel
          title={history?.patient.fullName ?? "Patient history"}
          className="min-w-0 lg:col-span-2"
        >
          {history ? (
            <div className="space-y-3">
              <p className="text-muted-foreground text-sm">
                Patient number {history.patient.patientNo} ·{" "}
                {history.encounters.length}{" "}
                {history.encounters.length === 1 ? "completed visit" : "completed visits"}
              </p>
              <PatientProgressTimeline encounters={history.encounters} />
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">
              {params.patient
                ? "This patient record is unavailable."
                : "Select a patient to review their visits."}
            </p>
          )}
        </Panel>
      </div>
    </>
  );
}

export default function DoctorPatientsPage({ searchParams }: DoctorPatientsProps) {
  return (
    <>
      <PageTitle
        title="Patients"
        description="Review completed visits for patients in your care."
      />
      <Suspense fallback={<LoadingRows label="Loading patients and visit history…" />}>
        <DoctorPatients searchParams={searchParams} />
      </Suspense>
    </>
  );
}
