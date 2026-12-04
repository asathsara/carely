import { Ticket, type LucideIcon } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";

export function VisitCard({
  doctorName,
  subtitle,
  status,
  children,
  footer,
}: {
  doctorName: string;
  subtitle?: string;
  status: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <article className="bg-card flex h-full flex-col gap-4 rounded-xl border p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-[1_1_10rem] items-center gap-3">
          <Image
            src="/doctor.svg"
            alt=""
            width={42}
            height={62}
            className="bg-secondary size-14 shrink-0 rounded-xl object-contain p-1.5"
          />
          <div className="min-w-0 wrap-anywhere">
            <h2 className="text-lg leading-tight font-semibold">{doctorName}</h2>
            {subtitle && <p className="text-muted-foreground mt-1 text-sm">{subtitle}</p>}
          </div>
        </div>
        {status}
      </header>
      {children}
      {footer && (
        <footer className="mt-auto flex flex-wrap gap-2 border-t pt-3">{footer}</footer>
      )}
    </article>
  );
}

export function AppointmentFact({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-1">
      <dt className="text-muted-foreground flex items-start gap-2 text-sm">
        <Icon aria-hidden="true" className="text-primary mt-0.5 size-4 shrink-0" />
        {label}
      </dt>
      <dd className="text-base font-semibold wrap-anywhere">{children}</dd>
    </div>
  );
}

export function AppointmentNumber({ number }: { number: number }) {
  return (
    <div className="bg-carely-primary-soft text-secondary-foreground flex min-w-0 flex-col items-center justify-center gap-1.5 rounded-lg px-2 py-3 text-center">
      <dt className="flex items-center justify-center gap-1.5 text-sm leading-tight font-medium">
        <Ticket aria-hidden="true" className="size-4 shrink-0" />
        Appointment number
      </dt>
      <dd className="text-3xl leading-none font-bold wrap-anywhere tabular-nums sm:text-4xl">
        #{number}
      </dd>
    </div>
  );
}
