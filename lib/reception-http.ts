import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { AuthError } from "@/lib/auth-guard";
import { appointmentHeaders, requireAppointmentSession } from "@/lib/appointment-http";
import { receptionPatientNoSchema } from "@/lib/schemas/reception";
import type { Actor } from "@/lib/services/access-policy";
import {
  listPatientAppointmentsByNumber,
  ReceptionServiceError,
} from "@/lib/services/reception";
import { BookingServiceError } from "@/lib/services/booking";
import { ServiceError } from "@/lib/services/service-error";

export const receptionHeaders = appointmentHeaders;

export async function requireReceptionSession(request: Request) {
  return requireAppointmentSession(request, ["receptionist"]);
}

export async function patientAppointmentsResponse(request: Request, actor: Actor) {
  const input = receptionPatientNoSchema.safeParse(
    new URL(request.url).searchParams.get("patientNo") ?? ""
  );
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0].message },
      { status: 400, headers: receptionHeaders }
    );
  }
  const result = await listPatientAppointmentsByNumber(input.data, actor);
  return NextResponse.json(result, { headers: receptionHeaders });
}

export function receptionError(error: unknown) {
  unstable_rethrow(error);
  if (
    error instanceof AuthError ||
    error instanceof ReceptionServiceError ||
    error instanceof BookingServiceError ||
    error instanceof ServiceError
  ) {
    return NextResponse.json(
      {
        error: error.message,
        ...(error instanceof ReceptionServiceError || error instanceof ServiceError
          ? { code: error.code }
          : {}),
      },
      { status: error.statusCode, headers: receptionHeaders }
    );
  }
  console.error("Reception request failed:", error);
  return NextResponse.json(
    { error: "Unable to complete the reception request. Please try again." },
    { status: 500, headers: receptionHeaders }
  );
}
