import { handleAvailabilityExceptions } from "@/lib/api/availability";

type Context = { params: Promise<{ userId: string }> };

function handle(request: Request, { params }: Context) {
  return handleAvailabilityExceptions(request, { role: "admin", params });
}

export { handle as GET, handle as POST, handle as DELETE };
