import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export function EmptyAppointments({
  history,
  hospitalPhone,
}: {
  history: boolean;
  hospitalPhone: string | null;
}) {
  const digits = hospitalPhone?.replace(/\D/g, "");
  const phone =
    digits && (hospitalPhone?.trimStart().startsWith("+") ? `+${digits}` : digits);
  return (
    <EmptyState
      title={history ? "No past appointments" : "No upcoming appointments"}
      description={
        <>
          <p>
            {history
              ? "Previous and cancelled appointments will appear here."
              : "Find a doctor and choose an available clinic date."}
          </p>
          {phone && (
            <p className="mt-2">
              Need help? Call reception on{" "}
              <a className="text-primary underline" href={`tel:${phone}`}>
                {hospitalPhone}
              </a>
              .
            </p>
          )}
        </>
      }
      action={
        !history && (
          <Link className={buttonVariants()} href="/patient/book">
            Book an appointment
          </Link>
        )
      }
    />
  );
}
