import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { PageTitle } from "@/components/workspace/workspace-ui";
import { StockEditor } from "@/components/pharmacy/stock-editor";
import { StockEditorSkeleton } from "@/components/pharmacy/stock-skeleton";

export const metadata: Metadata = { title: "Stock batches" };
export const instant = false;

export default async function StockEditorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <>
      <Link
        href="/pharmacy/inventory"
        className="text-primary mb-3 inline-flex items-center gap-2 text-sm font-medium hover:underline"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Inventory
      </Link>
      <PageTitle
        title="Stock batches"
        description="Check expiry dates and record incoming stock."
      />
      <Suspense fallback={<StockEditorSkeleton />}>
        <StockEditor medicineId={id} />
      </Suspense>
    </>
  );
}
