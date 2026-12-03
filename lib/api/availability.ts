import { NextResponse } from "next/server";
import { AuthError, requireRole } from "@/lib/auth-guard";
import { saveAvailabilitySchema } from "@/lib/schemas/availability";
import {
  getDoctorAvailability,
  saveDoctorAvailability,
} from "@/lib/services/availability";
import { ServiceError } from "@/lib/services/service-error";

type Access = { role: "doctor" } | { role: "admin"; params: Promise<{ userId: string }> };

export async function handleAvailability(request: Request, access: Access) {
  try {
    const session = await requireRole(access.role, request.headers);
    const actor = { userId: session.user.id, role: access.role };
    const targetUserId =
      access.role === "admin" ? (await access.params).userId : actor.userId;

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

function availabilityResponse(
  availability: Awaited<ReturnType<typeof getDoctorAvailability>>
) {
  return NextResponse.json(
    { availability },
    { headers: { "Cache-Control": "no-store" } }
  );
}
