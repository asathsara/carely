import { handleAvailability } from "@/lib/api/availability";

export function GET(request: Request) {
  return handleAvailability(request, { role: "doctor" });
}

export function POST(request: Request) {
  return handleAvailability(request, { role: "doctor" });
}
