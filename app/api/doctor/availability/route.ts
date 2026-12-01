import { handleAvailability } from "@/lib/api/availability";

function availability(request: Request) {
  return handleAvailability(request, { role: "doctor" });
}

export { availability as GET, availability as POST };
