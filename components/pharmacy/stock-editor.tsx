"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { SelectField } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { LoadingRows } from "@/components/workspace/loading-skeleton";
import { Panel } from "@/components/workspace/workspace-ui";
import { StockItemForm } from "./stock-item-form";
import { StockEditorSkeleton } from "./stock-skeleton";
import { useMedicineCatalogue } from "./pharmacy-api";
import { useVisiblePolling } from "@/lib/hooks/use-visible-polling";
import type { MedicineStockView, StockBatchesResponse } from "@/lib/schemas/pharmacy";

function MedicineBatches({
  medicine,
  today,
  onReceived,
}: {
  medicine: MedicineStockView;
  today: string;
  onReceived: () => Promise<void>;
}) {
  const { data, loading, error, refresh } = useVisiblePolling<StockBatchesResponse>(
    `/api/pharmacy/medicines/${medicine.id}/batches`
  );
  return (
    <div className="space-y-5">
      <Panel title="Receive a batch">
        <StockItemForm
          medicine={medicine}
          today={today}
          onSaved={() => {
            void refresh();
            void onReceived();
          }}
        />
      </Panel>
      <Panel title="Batch history">
        {loading && <LoadingRows label="Loading stock batches…" count={3} />}
        {error && (
          <p role="alert" className="text-destructive">
            Unable to load the latest batches.{" "}
            <Button variant="link" onClick={() => void refresh()}>
              Retry
            </Button>
          </p>
        )}
        {data && data.batches.length > 0 && (
          <Table aria-label="Batch history">
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Batch</TableHead>
                <TableHead scope="col" className="text-right">
                  Remaining
                </TableHead>
                <TableHead scope="col">Expiry</TableHead>
                <TableHead scope="col">Received</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.batches.map((batch) => {
                const expired = batch.expiryDate < data.today;

                return (
                  <TableRow key={batch.id}>
                    <TableHead scope="row" className="max-w-48 font-medium wrap-anywhere">
                      {batch.batchNo}
                    </TableHead>
                    <TableCell className="text-foreground text-right tabular-nums">
                      {batch.quantityOnHand}
                    </TableCell>
                    <TableCell>
                      <time dateTime={batch.expiryDate} className="whitespace-nowrap">
                        {batch.expiryDate}
                      </time>
                      {expired && <span className="text-destructive block">Expired</span>}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <time dateTime={batch.receivedAt}>
                        {new Date(batch.receivedAt).toLocaleString("en-GB", {
                          timeZone: "Asia/Colombo",
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </time>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        {data && !error && data.batches.length === 0 && (
          <EmptyState compact title="No batches received yet" />
        )}
      </Panel>
    </div>
  );
}

export function StockEditor() {
  const { data, loading, error, refresh } = useMedicineCatalogue();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [changingMedicine, startMedicineChange] = useTransition();
  const requestedId = searchParams.get("medicine");
  const medicine = data?.medicines.find((item) => item.id === requestedId);

  if (loading) return <StockEditorSkeleton />;

  return (
    <div className="space-y-5">
      {error && (
        <p role="alert" className="text-destructive">
          Unable to load the latest stock.{" "}
          <Button variant="link" onClick={() => void refresh()}>
            Retry
          </Button>
        </p>
      )}
      {data && !error && requestedId !== null && !medicine && (
        <p role="alert" className="text-destructive text-sm">
          This link points to a medicine that could not be found.
          {data.medicines.length > 0 && " Select a medicine to continue."}
        </p>
      )}
      {data && !error && data.medicines.length === 0 && (
        <EmptyState
          title="No medicines available to stock"
          description="Add a medicine to the catalogue before receiving stock."
          action={
            <Link href="/pharmacy" className={buttonVariants({ variant: "outline" })}>
              Open inventory
            </Link>
          }
        />
      )}
      {data && data.medicines.length > 0 && (
        <div
          className="bg-card space-y-3 rounded-xl border p-4"
          aria-busy={changingMedicine}
        >
          <SelectField
            id="stock-medicine"
            label="Medicine"
            placeholder="Select a medicine"
            items={data.medicines.map((item) => ({
              value: item.id,
              label: `${item.name} · ${item.strength} · ${item.form}${item.isActive ? "" : " (inactive)"}`,
            }))}
            value={medicine?.id ?? null}
            disabled={changingMedicine}
            onValueChange={(id) => {
              if (!id) return;
              startMedicineChange(() => {
                router.replace(`/pharmacy/stock?medicine=${encodeURIComponent(id)}`, {
                  scroll: false,
                });
              });
            }}
          />
          {medicine && !changingMedicine && (
            <p className="text-muted-foreground text-sm">
              Available{" "}
              <strong className="text-foreground">{medicine.quantityOnHand}</strong>
            </p>
          )}
        </div>
      )}
      {medicine && data && !changingMedicine && (
        <MedicineBatches
          key={medicine.id}
          medicine={medicine}
          today={data.today}
          onReceived={refresh}
        />
      )}
    </div>
  );
}
