import { CalendarDays, CalendarPlus, ListOrdered } from "lucide-react";
import Image from "next/image";

import Link from "next/link";
import { Suspense } from "react";
import { LoadingDashboard } from "@/components/workspace/loading-skeleton";
import { formatPatientDate } from "@/lib/patient-appointments";
import { requireRole } from "@/lib/auth-guard";
import { getPatientAppointments } from "@/lib/services/patient-booking";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FactCard, StatusBadge } from "@/components/patient/patient-shared";
import { PageTitle, Panel } from "@/components/workspace/workspace-ui";
import { appContent } from "@/lib/config/content";
import { getPatientPrescriptionSummary } from "@/lib/services/prescription";
import { cn } from "@/lib/utils";

const prescriptionDate = new Intl.DateTimeFormat("en-LK", {
  dateStyle: "medium",
  timeZone: "Asia/Colombo",
});

const quickActions = [
  {
    title: "Book an appointment",
    description: "Choose a doctor and clinic date",
    href: "/patient/book",
    icon: CalendarPlus,
  },
  {
    title: "My appointments",
    description: "See your confirmed bookings",
    href: "/patient/appointments",
    icon: CalendarDays,
  },
  {
    title: "Live queue",
    description: "Check your place in line",
    href: "/patient/queue",
    icon: ListOrdered,
  },
];

async function PatientDashboard() {
  const session = await requireRole("patient");
  const [appointments, { latest, pendingCount }] = await Promise.all([
    getPatientAppointments(session.user.id),
    getPatientPrescriptionSummary({ userId: session.user.id, role: session.user.role }),
  ]);
  const upcoming = appointments.filter((item) => item.isUpcoming);
  const next = upcoming[0];
  return (
    <>
      <PageTitle
        title="Dashboard"
        description="Manage your appointments, queue status, and prescriptions from one place."
        action={
          <Image
            src="/images/dashboard-health.svg"
            alt={`${appContent.brand.name} health assistant`}
            width={74}
            height={94}
            priority
          />
        }
      />

      <div className="mb-5 grid gap-5 lg:grid-cols-[2fr_1fr]">
        <Card className="p-5 sm:p-6">
          {next ? (
            <>
              <div className="flex items-center justify-between gap-4">
                <p className="text-primary text-xs font-semibold tracking-wider uppercase">
                  Next appointment
                </p>
                <StatusBadge tone="green">Confirmed</StatusBadge>
              </div>
              <h2 className="mt-3 text-xl font-bold">{next.doctorName}</h2>
              <p className="text-muted-foreground mt-1.5 text-xs sm:text-sm">
                {next.specialtyName ?? "General clinic"}
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <FactCard label="Date" value={formatPatientDate(next.date)} />
                <FactCard label="Appointment number" value={`#${next.appointmentNo}`} />
                <FactCard label="Patient number" value={next.patientNo} />
              </div>
              <div className="mt-4 flex flex-wrap gap-2.5">
                <Link
                  className={buttonVariants({ size: "sm" })}
                  href="/patient/appointments"
                >
                  View appointment
                </Link>
                <Link
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                  href="/patient/book"
                >
                  Book another appointment
                </Link>
              </div>
            </>
          ) : (
            <EmptyState
              compact
              title="No upcoming appointments"
              description="Find a doctor and choose an available clinic date."
              action={
                <Link className={buttonVariants({ size: "sm" })} href="/patient/book">
                  Book an appointment
                </Link>
              }
            />
          )}
        </Card>

        <Card className="p-5 sm:p-6">
          <p className="text-primary text-xs font-semibold tracking-wider uppercase">
            Live queue
          </p>
          <h2 className="mt-3 text-xl font-bold">Check in at reception</h2>
          <p className="text-muted-foreground mt-2 text-xs leading-relaxed sm:text-sm">
            Keep your appointment number for your visit. Reception can help with check-in
            and queue updates.
          </p>
          <div className="mt-4">
            <StatusBadge tone="blue">Reception check-in</StatusBadge>
          </div>
          <Link
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-4")}
            href="/patient/queue"
          >
            Open live queue
          </Link>
        </Card>
      </div>

      <div className="mb-5 grid gap-4 xl:grid-cols-3">
        {[
          {
            label: "Upcoming appointments",
            val: String(upcoming.length),
          },
          {
            label: "Awaiting pharmacy dispensing",
            val: String(pendingCount),
            status: pendingCount ? "Issued" : "None",
          },
          {
            label: "Email status",
            val: session.user.emailVerified ? "Verified" : "Unverified",
            status: "Patient account",
          },
        ].map((item) => (
          <Card key={item.label} className="min-h-28 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                {item.label}
              </p>
              {item.status && <StatusBadge tone="green">{item.status}</StatusBadge>}
            </div>
            <p className="mt-2 text-2xl font-bold">{item.val}</p>
          </Card>
        ))}
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel title="Quick actions" className="p-5 sm:p-6">
          <ul className="space-y-2">
            {quickActions.map(({ title, description, href, icon: Icon }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="group bg-carely-surface hover:border-primary/30 hover:bg-secondary focus-visible:outline-primary flex items-center gap-3 rounded-lg border border-transparent p-3 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  <span className="bg-secondary text-primary group-hover:bg-card grid size-11 shrink-0 place-items-center rounded-lg">
                    <Icon aria-hidden="true" className="size-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="group-hover:text-primary block text-base font-semibold">
                      {title}
                    </span>
                    <span className="text-muted-foreground block text-sm leading-5">
                      {description}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>

        <Card className="p-5 sm:p-6">
          <header className="mb-4 text-center">
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
              <h2 className="text-lg font-semibold">Latest prescription</h2>
              {latest && (
                <StatusBadge tone={latest.status === "dispensed" ? "green" : "blue"}>
                  {latest.status === "dispensed" ? "Dispensed" : "Issued"}
                </StatusBadge>
              )}
            </div>
            {latest && (
              <p className="text-muted-foreground mt-2 text-sm [overflow-wrap:anywhere]">
                Issued by {latest.doctorName} ·{" "}
                <time dateTime={latest.createdAt}>
                  {prescriptionDate.format(new Date(latest.createdAt))}
                </time>
              </p>
            )}
          </header>
          {latest ? (
            <>
              {latest.items.length ? (
                <ul className="bg-carely-surface divide-y rounded-lg border px-4">
                  {latest.items.slice(0, 2).map((item) => (
                    <li key={item.id} className="py-3 [overflow-wrap:anywhere]">
                      <p className="text-base font-semibold">
                        {[item.name, item.strength].filter(Boolean).join(" ")}
                      </p>
                      <p className="text-muted-foreground mt-1 text-sm leading-5">
                        {item.dosage} · {item.frequency} ·{" "}
                        <span className="whitespace-nowrap">
                          {item.durationDays} {item.durationDays === 1 ? "day" : "days"}
                        </span>
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState compact title="No medicines listed on this prescription" />
              )}
              <Link
                className={cn(
                  buttonVariants({ variant: "outline", fullWidth: true }),
                  "mt-4"
                )}
                href="/patient/prescriptions"
              >
                View full prescription
              </Link>
            </>
          ) : (
            <EmptyState
              compact
              title="No prescriptions yet"
              description="Your prescriptions will appear here once your doctor issues them."
            />
          )}
        </Card>
      </div>
    </>
  );
}

export default function PatientPage() {
  return (
    <Suspense fallback={<LoadingDashboard label="Loading your dashboard…" />}>
      <PatientDashboard />
    </Suspense>
  );
}
