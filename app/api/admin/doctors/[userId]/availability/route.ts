import { handleAvailability } from "@/lib/api/availability";

type Context = { params: Promise<{ userId: string }> };

export function GET(request: Request, { params }: Context) {
  return handleAvailability(request, { role: "admin", params });
}

export function POST(request: Request, { params }: Context) {
  return handleAvailability(request, { role: "admin", params });
}
