import { handleAvailabilityExceptions } from "@/lib/api/availability";

function handle(request: Request) {
  return handleAvailabilityExceptions(request, { role: "doctor" });
}

export { handle as GET, handle as POST, handle as DELETE };
