import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { PatientAccountStatusButton } from "@/components/admin/patient-account-status-button";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { LoadingRows } from "@/components/workspace/loading-skeleton";
import { PageTitle } from "@/components/workspace/workspace-ui";
import { requireRole } from "@/lib/auth-guard";
import {
  listPatientAccounts,
  PATIENT_ACCOUNT_SEARCH_MAX_LENGTH,
} from "@/lib/services/patient-accounts";

export const metadata: Metadata = { title: "Patient Accounts" };
export const instant = false;

const path = "/admin/patient-accounts";
const signupDate = new Intl.DateTimeFormat("en-LK", {
  dateStyle: "medium",
  timeZone: "Asia/Colombo",
});
type SearchParams = Promise<{ q?: string | string[]; page?: string | string[] }>;

async function AccountDirectory({ searchParams }: { searchParams: SearchParams }) {
  const { user } = await requireRole("admin");
  const { q, page } = await searchParams;
  const { accounts, query, currentPage, totalPages } = await listPatientAccounts(
    {
      q: typeof q === "string" ? q : undefined,
      page: typeof page === "string" ? page : undefined,
    },
    { userId: user.id, role: user.role }
  );

  function pageHref(page: number) {
    const params = new URLSearchParams({ page: String(page) });
    if (query) params.set("q", query);
    return `${path}?${params}`;
  }

  return (
    <div className="space-y-4">
      <Form action={path} className="flex flex-wrap items-end gap-3">
        <Input
          key={query}
          id="patient-account-search"
          name="q"
          type="search"
          label="Search by name or email"
          showLabel
          defaultValue={query}
          maxLength={PATIENT_ACCOUNT_SEARCH_MAX_LENGTH}
          controlSize="compact"
        />
        <Button type="submit">Search</Button>
        {query && (
          <Link href={path} className={buttonVariants({ variant: "ghost" })}>
            Clear search
          </Link>
        )}
      </Form>
      {accounts.length === 0 ? (
        <EmptyState
          compact
          title={query ? "No matching patient accounts" : "No patient accounts yet"}
        />
      ) : (
        <Table aria-label="Patient accounts" className="min-w-max">
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Name</TableHead>
              <TableHead scope="col">Email</TableHead>
              <TableHead scope="col">Email verified</TableHead>
              <TableHead scope="col">Status</TableHead>
              <TableHead scope="col">Sign-up date</TableHead>
              <TableHead scope="col">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {accounts.map(({ id, name, email, emailVerified, banned, createdAt }) => (
              <TableRow key={id}>
                <TableCell className="text-foreground font-semibold">{name}</TableCell>
                <TableCell>{email}</TableCell>
                <TableCell>{emailVerified ? "Verified" : "Unverified"}</TableCell>
                <TableCell>
                  <Badge>{banned ? "Disabled" : "Active"}</Badge>
                </TableCell>
                <TableCell>
                  <time dateTime={createdAt.toISOString()}>
                    {signupDate.format(createdAt)}
                  </time>
                </TableCell>
                <TableCell>
                  <PatientAccountStatusButton id={id} name={name} active={!banned} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {totalPages > 1 && (
        <nav
          aria-label="Patient account pages"
          className="flex flex-wrap items-center justify-end gap-3"
        >
          <span className="text-muted-foreground text-sm">
            Page {currentPage} of {totalPages}
          </span>
          {currentPage > 1 && (
            <Link
              href={pageHref(currentPage - 1)}
              className={buttonVariants({ size: "sm", variant: "outline" })}
            >
              Previous
            </Link>
          )}
          {currentPage < totalPages && (
            <Link
              href={pageHref(currentPage + 1)}
              className={buttonVariants({ size: "sm", variant: "outline" })}
            >
              Next
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}

export default function PatientAccountsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <>
      <PageTitle
        title="Patient Accounts"
        description="Manage access to the patient portal."
      />
      <Suspense fallback={<LoadingRows label="Loading patient accounts…" />}>
        <AccountDirectory searchParams={searchParams} />
      </Suspense>
    </>
  );
}
