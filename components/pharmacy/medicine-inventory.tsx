"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import { LoadingRows } from "@/components/workspace/loading-skeleton";
import { cn } from "@/lib/utils";
import { MedicineForm } from "./medicine-form";
import { StockBadge } from "./stock-badge";
import { useMedicineCatalogue } from "./pharmacy-api";
import type { MedicineStockView } from "@/lib/schemas/pharmacy";

const quantityFormat = new Intl.NumberFormat("en-GB");

export function MedicineInventory() {
  const { data, loading, error, refreshing, refresh } = useMedicineCatalogue();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<MedicineStockView | undefined>();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const medicines = data?.medicines ?? [];
  const activeMedicines = medicines.filter((medicine) => medicine.isActive);

  const outOfStock = activeMedicines.filter(
    (medicine) => medicine.quantityOnHand === 0
  ).length;

  const summary = [
    { label: "Total medicines", count: medicines.length, detail: "Active and inactive" },
    {
      label: "Active medicines",
      count: activeMedicines.length,
      detail: "Selectable on new prescriptions",
    },
    {
      label: "Out of stock",
      count: outOfStock,
      detail: "Active medicines with zero available",
      needsAttention: outOfStock > 0,
    },
  ];
  const filtered = medicines.filter((item) =>
    `${item.name} ${item.form} ${item.strength} ${item.id}`
      .toLowerCase()
      .includes(query.trim().toLowerCase())
  );

  return (
    <>
      {error && (
        <p role="alert" className="text-destructive mb-4">
          Unable to load the latest stock.{" "}
          <Button variant="link" onClick={() => void refresh()}>
            Retry
          </Button>
        </p>
      )}
      {data && (
        <dl
          aria-label="Inventory summary"
          className="mb-6 grid gap-3 min-[480px]:grid-cols-3"
        >
          {summary.map(({ label, count, detail, needsAttention }) => (
            <div
              key={label}
              className="bg-card grid grid-cols-[1fr_auto] items-start gap-x-3 rounded-xl border p-3 min-[480px]:grid-cols-1 min-[480px]:grid-rows-[auto_auto_1fr] sm:p-4"
            >
              <dt className="text-sm font-semibold">{label}</dt>
              <dd
                className={cn(
                  "row-span-2 text-xl font-semibold tabular-nums min-[480px]:row-span-1 min-[480px]:mt-2 sm:text-2xl",
                  needsAttention && "text-destructive"
                )}
              >
                {quantityFormat.format(count)}
              </dd>
              <dd className="text-muted-foreground text-xs min-[480px]:mt-1">{detail}</dd>
            </div>
          ))}
        </dl>
      )}
      {message && (
        <p role="status" className="text-primary mb-4 text-sm">
          {message}
        </p>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <Card className="p-4 sm:p-6">
          <div className="mb-5 flex flex-wrap items-end gap-4">
            <div className="min-w-0 flex-1">
              <Input
                id="inventory-search"
                label="Search medicines"
                showLabel
                placeholder="Name, form or strength"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                controlSize="compact"
              />
            </div>
            <DialogTrigger render={<Button />} onClick={() => setSelected(undefined)}>
              Add medicine
            </DialogTrigger>
            <Button variant="outline" disabled={refreshing} onClick={() => void refresh()}>
              {refreshing ? "Refreshing…" : "Refresh"}
            </Button>
          </div>
          {loading && (
            <LoadingRows
              label="Loading medicine inventory…"
              rowClassName="bg-carely-surface border-0"
            />
          )}
          <div className="space-y-3">
            {filtered.map((medicine) => (
              <article
                key={medicine.id}
                className="bg-carely-surface grid grid-cols-[minmax(0,1fr)_minmax(6rem,30%)] items-start gap-x-4 gap-y-3 rounded-xl p-4 lg:grid-cols-[minmax(0,1fr)_8rem_11rem] lg:gap-x-5"
              >
                <div className="min-w-0 space-y-1">
                  <h2 className="text-sm font-semibold wrap-anywhere">{medicine.name}</h2>
                  <p className="text-muted-foreground text-sm wrap-anywhere">
                    {medicine.form} · {medicine.strength}
                  </p>
                  <StockBadge medicine={medicine} />
                </div>
                <dl className="text-right text-sm">
                  <dt className="text-muted-foreground text-xs">Available</dt>
                  <dd className="font-semibold tabular-nums">
                    {quantityFormat.format(medicine.quantityOnHand)}
                  </dd>
                  {medicine.nextExpiryDate && (
                    <>
                      <dt className="text-muted-foreground mt-1 text-xs">Next expiry</dt>
                      <dd className="text-xs tabular-nums">
                        <time dateTime={medicine.nextExpiryDate}>
                          {medicine.nextExpiryDate}
                        </time>
                      </dd>
                    </>
                  )}
                </dl>
                <div className="col-span-2 flex flex-wrap justify-end gap-2 lg:col-span-1 lg:self-center">
                  <DialogTrigger
                    render={<Button variant="outline" size="sm" />}
                    aria-label={`Edit ${medicine.name} ${medicine.strength} ${medicine.form}`}
                    onClick={() => setSelected(medicine)}
                  >
                    Edit
                  </DialogTrigger>
                  <Link
                    href={`/pharmacy/inventory/${medicine.id}/stock`}
                    aria-label={`Stock batches for ${medicine.name} ${medicine.strength} ${medicine.form}`}
                    className={buttonVariants({ variant: "secondary", size: "sm" })}
                  >
                    Stock batches
                  </Link>
                </div>
              </article>
            ))}
            {data && !loading && !error && !filtered.length && (
              <EmptyState
                compact
                title={
                  medicines.length
                    ? "No medicines match your search"
                    : "No medicines in the catalogue yet"
                }
                description={
                  !medicines.length
                    ? "Add a medicine to start tracking its stock."
                    : undefined
                }
                action={
                  medicines.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setQuery("")}
                    >
                      Clear search
                    </Button>
                  )
                }
              />
            )}
          </div>
        </Card>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{selected ? "Edit medicine" : "Add medicine"}</DialogTitle>
            <DialogDescription>
              Use the name, form and strength shown on the package.
            </DialogDescription>
          </DialogHeader>
          <MedicineForm
            key={`${selected?.id ?? "new"}-${open}`}
            medicine={selected}
            onCancel={() => setOpen(false)}
            onSaved={() => {
              setOpen(false);
              setMessage(selected ? "Medicine updated." : "Medicine added.");
              void refresh();
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
