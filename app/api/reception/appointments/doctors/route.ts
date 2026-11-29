import { NextResponse } from "next/server";
import { requireAppointmentSession } from "@/lib/appointment-http";
import { receptionError, receptionHeaders } from "@/lib/reception-http";
import { listReceptionAppointmentDoctors } from "@/lib/services/reception";

export async function GET(request: Request) {
  try {
    await requireAppointmentSession(request, ["receptionist"]);
    const doctors = await listReceptionAppointmentDoctors();
    return NextResponse.json({ doctors }, { headers: receptionHeaders });
  } catch (error) {
    return receptionError(error);
  }
}
