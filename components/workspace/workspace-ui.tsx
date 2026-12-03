import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import type { Metric } from "@/lib/schemas/screens";

function PageTitle({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
        <p className="text-muted-foreground max-w-3xl text-sm">{description}</p>
      </div>
      {action}
    </header>
  );
}

function StatCards({ metrics }: { metrics: Metric[] }) {
  const tones = {
    blue: "bg-carely-info text-primary",
    sky: "bg-carely-sky-soft text-carely-sky",
    green: "bg-carely-success-soft text-carely-success",
    amber: "bg-[#fff6df] text-[#c47b00]",
    red: "bg-red-50 text-red-500",
  };
  const fallback: Array<keyof typeof tones> = ["blue", "sky", "green", "blue"];
  return (
    <div
      className={`mb-6 grid gap-3 ${
        metrics.length === 3 ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-2 lg:grid-cols-4"
      }`}
    >
      {metrics.map((metric, index) => (
        <Card
          key={metric.label}
          className={`border-0 p-3 sm:p-4 ${tones[metric.tone ?? fallback[index % fallback.length]]}`}
        >
          <p className="text-muted-foreground text-xs sm:text-sm">{metric.label}</p>
          <p className="mt-1 text-xl font-bold sm:mt-2 sm:text-2xl">{metric.value}</p>
          {metric.note ? (
            <p className="text-muted-foreground mt-1 hidden text-xs sm:block">
              {metric.note}
            </p>
          ) : null}
        </Card>
      ))}
    </div>
  );
}

function Panel({
  title,
  children,
  className = "",
  action,
}: {
  title: string;
  children: ReactNode;
  className?: string;
  action?: ReactNode;
}) {
  return (
    <Card className={`p-4 sm:p-6 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </Card>
  );
}

export { PageTitle, Panel, StatCards };
