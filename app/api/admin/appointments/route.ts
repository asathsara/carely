import { requireRole } from "@/lib/auth-guard";
import { patientAppointmentsResponse, receptionError } from "@/lib/reception-http";

export async function GET(request: Request) {
  try {
    const { user } = await requireRole("admin", request.headers);
    return await patientAppointmentsResponse(request, {
      userId: user.id,
      role: user.role,
    });
  } catch (error) {
    return receptionError(error);
  }
}
