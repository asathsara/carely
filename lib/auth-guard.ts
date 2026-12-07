import { headers } from "next/headers";
import { cache } from "react";
import { auth } from "@/lib/auth";

// HTTP-aware error so layouts and API routes can return 401/403 cleanly.
export class AuthError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number = 401) {
    super(message);
    this.name = "AuthError";
    this.statusCode = statusCode;
  }
}

type AuthSession = NonNullable<Awaited<ReturnType<typeof auth.api.getSession>>>;

const getRequestSession = cache(async () =>
  auth.api.getSession({
    headers: await headers(),
  })
);

// Checks for a valid, non-banned session (uses Next.js headers() if none passed).
export async function requireAuth(requestHeaders?: Headers): Promise<AuthSession> {
  const session = requestHeaders
    ? await auth.api.getSession({ headers: requestHeaders })
    : await getRequestSession();

  if (!session?.user) {
    throw new AuthError("Unauthorized: Session required", 401);
  }

  // Banned accounts still fail here even if a session cookie exists.
  if (session.user.banned) {
    throw new AuthError("Your account is unavailable.", 403);
  }

  return session;
}

// Verifies the user is signed in and has one of the allowed roles.
export async function requireRole(
  roles: string | string[],
  requestHeaders?: Headers
): Promise<AuthSession> {
  const allowedRoles = Array.isArray(roles) ? roles : [roles];

  if (allowedRoles.length === 0) {
    throw new Error(
      "requireRole() called with no roles — pass at least one role string."
    );
  }

  // First verify authentication, then check role authorization.
  const session = await requireAuth(requestHeaders);
  const userRole = session.user.role;

  if (!userRole || !allowedRoles.includes(userRole)) {
    throw new AuthError("Forbidden: Insufficient privileges", 403);
  }

  return session;
}
