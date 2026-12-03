import {
  patientAppointmentsResponse,
  receptionError,
  requireReceptionSession,
} from "@/lib/reception-http";

export async function GET(request: Request) {
  try {
    const session = await requireReceptionSession(request);
    return await patientAppointmentsResponse(request, {
      userId: session.user.id,
      role: session.user.role,
    });
  } catch (error) {
    return receptionError(error);
  }
}
