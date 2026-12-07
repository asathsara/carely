import { redirect, unstable_rethrow } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell } from "@/components/workspace/app-shell";
import { AuthError, requireRole } from "@/lib/auth-guard";

export const instant = false;

function getInitials(name: string) {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .map((part) => part[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "AD"
  );
}

export default async function AdminLayout({ children }: { children: ReactNode }) {
  let session: Awaited<ReturnType<typeof requireRole>>;
  try {
    session = await requireRole("admin");
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof AuthError) {
      redirect("/login?callbackUrl=/admin");
    }
    throw error;
  }

  return (
    <AppShell
      role="admin"
      user={{
        name: session.user.name || "System Admin",
        initials: getInitials(session.user.name || "System Admin"),
      }}
    >
      {children}
    </AppShell>
  );
}
