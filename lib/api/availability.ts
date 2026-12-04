import { NextResponse } from "next/server";
import { AuthError, requireRole } from "@/lib/auth-guard";
import {
  addAvailabilityExceptionSchema,
  removeAvailabilityExceptionSchema,
  saveAvailabilitySchema,
} from "@/lib/schemas/availability";
import {
  addAvailabilityException,
  DateHasBookingsError,
  getDoctorAvailability,
  listAvailabilityExceptions,
  removeAvailabilityException,
  saveDoctorAvailability,
} from "@/lib/services/availability";
import { ServiceError } from "@/lib/services/service-error";

type Access = { role: "doctor" } | { role: "admin"; params: Promise<{ userId: string }> };

async function getAvailabilityAccess(request: Request, access: Access) {
  const session = await requireRole(access.role, request.headers);
  const actor = { userId: session.user.id, role: access.role };
  const targetUserId =
    access.role === "admin" ? (await access.params).userId : actor.userId;
  return { actor, targetUserId };
}

export async function handleAvailability(request: Request, access: Access) {
  try {
    const { actor, targetUserId } = await getAvailabilityAccess(request, access);

    if (request.method !== "POST") {
      const availability = await getDoctorAvailability(actor, targetUserId);
      return availabilityResponse(availability);
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Request body must be valid JSON." },
        { status: 400 }
      );
    }

    const parsed = saveAvailabilitySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Please check the clinic hours and patient capacity.",
          details: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const availability = await saveDoctorAvailability(actor, targetUserId, parsed.data);
    return availabilityResponse(availability);
  } catch (error) {
    if (error instanceof AuthError || error instanceof ServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }

    console.error("Doctor availability request failed:", error);
    return NextResponse.json(
      { error: "Unable to access the weekly schedule. Please try again." },
      { status: 500 }
    );
  }
}

export async function handleAvailabilityExceptions(request: Request, access: Access) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const { actor, targetUserId } = await getAvailabilityAccess(request, access);
    if (request.method === "GET") {
      const exceptions = await listAvailabilityExceptions(actor, targetUserId);
      return NextResponse.json({ exceptions }, { headers });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Request body must be valid JSON." },
        { status: 400, headers }
      );
    }

    if (request.method === "DELETE") {
      const parsed = removeAvailabilityExceptionSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0].message },
          { status: 400, headers }
        );
      }
      await removeAvailabilityException(
        actor,
        targetUserId,
        parsed.data.date,
        parsed.data.sessionId
      );
      return new NextResponse(null, { status: 204, headers });
    }

    const parsed = addAvailabilityExceptionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0].message },
        { status: 400, headers }
      );
    }
    const exception = await addAvailabilityException(
      actor,
      targetUserId,
      parsed.data.date,
      parsed.data.reason,
      parsed.data.sessionId
    );
    return NextResponse.json({ exception }, { status: 201, headers });
  } catch (error) {
    if (error instanceof DateHasBookingsError) {
      return NextResponse.json(
        { error: error.message, code: error.code, count: error.count },
        { status: error.statusCode, headers }
      );
    }
    if (error instanceof AuthError || error instanceof ServiceError) {
      return NextResponse.json(
        {
          error: error.message,
          ...(error instanceof ServiceError && { code: error.code }),
        },
        { status: error.statusCode, headers }
      );
    }
    console.error("Doctor availability exceptions request failed:", error);
    return NextResponse.json(
      { error: "Unable to access blocked dates. Please try again." },
      { status: 500, headers }
    );
  }
}

function availabilityResponse(
  availability: Awaited<ReturnType<typeof getDoctorAvailability>>
) {
  return NextResponse.json(
    { availability },
    { headers: { "Cache-Control": "no-store" } }
  );
}
