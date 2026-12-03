"use client";
import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { LoadingRows } from "@/components/workspace/loading-skeleton";
import { PrescriptionMedicineList } from "@/components/workspace/prescription-medicine-list";
import { Panel } from "@/components/workspace/workspace-ui";
import { formatClinicTimestamp } from "@/lib/patient-appointments";
import { cn } from "@/lib/utils";
import { writePharmacy } from "./pharmacy-api";
import type {
  DispensingEligibility,
  PharmacistPrescriptionView,
  PharmacyPrescriptionSearchResponse,
  PrescriptionResponse,
} from "@/lib/schemas/prescription";

const eligibilityLabels: Record<DispensingEligibility["status"], string> = {
  ready: "Ready to dispense",
  dispensed: "Dispensed",
  empty: "Nothing to dispense",
  insufficient_stock: "Insufficient stock",
};

async function readPrescription(id: string) {
  const response = await fetch(`/api/prescriptions/${encodeURIComponent(id)}`);
  const result: PrescriptionResponse & { error?: string } = await response.json();
  if (!response.ok) throw new Error(result.error || "Unable to load prescription.");
  return result.prescription;
}

export function PrescriptionReader() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<
    (PharmacyPrescriptionSearchResponse & { query: string; page: number }) | null
  >(null);
  const [data, setData] = useState<PharmacistPrescriptionView | null>(null);
  const [message, setMessage] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [action, setAction] = useState<"search" | "review" | "dispense" | null>(null);
  const busy = useRef(false);
  const detail = useRef<HTMLDivElement>(null);
  const dispenseTrigger = useRef<HTMLButtonElement>(null);
  const cancelDispense = useRef<HTMLButtonElement>(null);
  const pending = action !== null;
  const selectedId = data?.id;

  useEffect(() => {
    if (selectedId) detail.current?.focus();
  }, [selectedId]);

  async function search(term: string, page = 1) {
    if (busy.current) return;
    const clean = term.trim();
    if (!clean) {
      setMessage("Enter a patient name or number.");
      return;
    }
    busy.current = true;
    setMessage("");
    setData(null);
    setResults(null);
    setAction("search");
    try {
      const params = new URLSearchParams({ q: clean, page: String(page) });
      const response = await fetch(`/api/pharmacy/prescriptions?${params}`);
      const result: PharmacyPrescriptionSearchResponse & { error?: string } =
        await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to find prescriptions.");
      setResults({ ...result, query: clean, page });
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to find prescriptions."
      );
    } finally {
      busy.current = false;
      setAction(null);
    }
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void search(query);
  }

  async function review(id: string) {
    if (busy.current) return;
    busy.current = true;
    setMessage("");
    setData(null);
    setAction("review");
    try {
      setData(await readPrescription(id));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to load prescription.");
    } finally {
      busy.current = false;
      setAction(null);
    }
  }

  async function dispense() {
    if (!data || busy.current || data.dispensing.status !== "ready") return;

    busy.current = true;
    setMessage("");
    setAction("dispense");
    let updated: PharmacistPrescriptionView | null;
    try {
      await writePharmacy(
        `/api/pharmacy/prescriptions/${encodeURIComponent(data.id)}/dispense`,
        "POST",
        {}
      );
      updated = { ...data, status: "dispensed", dispensing: { status: "dispensed" } };
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to dispense prescription."
      );
      updated = await readPrescription(data.id).catch(() => null);
    } finally {
      busy.current = false;
      setAction(null);
      setConfirmOpen(false);
    }
    setData(updated);
    if (updated) {
      const { id, status } = updated;
      setResults(
        (current) =>
          current && {
            ...current,
            prescriptions: current.prescriptions.map((item) =>
              item.id === id ? { ...item, status } : item
            ),
          }
      );
    }
  }
  return (
    <>
      <form
        onSubmit={submitSearch}
        className="bg-card flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-end"
      >
        <Image
          src="/images/prescription.svg"
          alt=""
          width={38}
          height={52}
          className="mr-1 hidden shrink-0 self-center sm:block"
        />
        <div className="min-w-0 flex-1">
          <Input
            id="prescription-lookup"
            label="Patient name or number"
            showLabel
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="e.g. PAT-000012"
            controlSize="compact"
            disabled={pending}
            maxLength={120}
            required
          />
        </div>
        <Button type="submit" className="min-h-11" disabled={pending}>
          {action === "search" ? "Searching…" : "Find prescriptions"}
        </Button>
      </form>
      {action === "search" && (
        <div className="mt-5">
          <LoadingRows label="Finding prescriptions…" count={1} rowClassName="min-h-36" />
        </div>
      )}
      {message && (
        <p role="alert" className="text-destructive mt-4 text-sm">
          {message}
        </p>
      )}
      {results && (
        <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
          <Panel title="Search results">
            {results.prescriptions.length ? (
              <ul className="space-y-2">
                {results.prescriptions.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      disabled={pending}
                      aria-pressed={data?.id === item.id}
                      onClick={() => void review(item.id)}
                      className={cn(
                        "w-full space-y-1 rounded-lg border p-3 text-left text-sm disabled:opacity-75",
                        data?.id === item.id
                          ? "border-primary bg-secondary"
                          : "hover:bg-muted"
                      )}
                    >
                      <span className="block font-semibold">{item.patientName}</span>
                      <span className="text-muted-foreground block">
                        {item.patientNo} · {item.doctorName}
                      </span>
                      <span className="text-muted-foreground block">
                        <time dateTime={item.createdAt}>
                          {formatClinicTimestamp(item.createdAt)}
                        </time>
                        {" · "}
                        {item.status === "dispensed" ? "Dispensed" : "Issued"}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState compact title="No matching prescriptions" />
            )}
            {(results.page > 1 || results.hasMore) && (
              <div className="mt-4 flex items-center justify-between gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pending || results.page <= 1}
                  onClick={() => void search(results.query, results.page - 1)}
                >
                  Previous
                </Button>
                <span className="text-muted-foreground text-xs">Page {results.page}</span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pending || !results.hasMore}
                  onClick={() => void search(results.query, results.page + 1)}
                >
                  Next
                </Button>
              </div>
            )}
          </Panel>
          {action === "review" && <LoadingRows label="Loading prescription…" count={1} />}
          {data && (
            <div
              ref={detail}
              tabIndex={-1}
              className="focus-visible:outline-ring scroll-mt-4 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <Panel title={data.patientName} action={<Badge>{data.patientNo}</Badge>}>
                <p className="text-muted-foreground mb-4 text-sm">
                  {data.doctorName} ·{" "}
                  <time dateTime={data.createdAt}>
                    {formatClinicTimestamp(data.createdAt)}
                  </time>
                </p>
                <PrescriptionMedicineList items={data.items} showQuantity />
                <div className="mt-5 space-y-2">
                  <p role="status" className="text-sm font-semibold">
                    {eligibilityLabels[data.dispensing.status]}
                  </p>
                  {data.dispensing.status === "insufficient_stock" && (
                    <p className="text-destructive text-sm">
                      Short on {data.dispensing.shortMedicines.join(", ")}.
                    </p>
                  )}
                  <AlertDialog
                    open={confirmOpen}
                    onOpenChange={(open) => {
                      if (!busy.current) setConfirmOpen(open);
                    }}
                  >
                    {data.dispensing.status !== "dispensed" && (
                      <AlertDialogTrigger
                        ref={dispenseTrigger}
                        render={<Button />}
                        disabled={pending || data.dispensing.status !== "ready"}
                      >
                        Dispense prescription
                      </AlertDialogTrigger>
                    )}
                    <AlertDialogContent
                      initialFocus={cancelDispense}
                      finalFocus={() => {
                        const trigger = dispenseTrigger.current;
                        return trigger && !trigger.disabled ? trigger : detail.current;
                      }}
                    >
                      <AlertDialogHeader>
                        <AlertDialogTitle>Confirm dispensing</AlertDialogTitle>
                        <AlertDialogDescription className="wrap-anywhere">
                          Dispense this prescription for{" "}
                          <strong>{data.patientName}</strong> ({data.patientNo})? This
                          will deduct the medicines from stock.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel ref={cancelDispense} disabled={pending}>
                          Cancel
                        </AlertDialogCancel>
                        <Button
                          type="button"
                          aria-disabled={pending}
                          onClick={() => void dispense()}
                        >
                          {action === "dispense"
                            ? "Dispensing…"
                            : "Dispense prescription"}
                        </Button>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </Panel>
            </div>
          )}
        </div>
      )}
    </>
  );
}
