import { NextResponse } from "next/server";
import {
  receptionError,
  receptionHeaders,
  requireReceptionSession,
} from "@/lib/reception-http";
import { receptionPatientNoSchema } from "@/lib/schemas/reception";
import { listPatientAppointmentsByNumber } from "@/lib/services/reception";

export async function GET(request: Request) {
  try {
    const session = await requireReceptionSession(request);
    const input = receptionPatientNoSchema.safeParse(
      new URL(request.url).searchParams.get("patientNo") ?? ""
    );
    if (!input.success) {
      return NextResponse.json(
        { error: input.error.issues[0].message },
        { status: 400, headers: receptionHeaders }
      );
    }
    const result = await listPatientAppointmentsByNumber(input.data, {
      userId: session.user.id,
      role: session.user.role,
    });
    return NextResponse.json(result, { headers: receptionHeaders });
  } catch (error) {
    return receptionError(error);
  }
}
