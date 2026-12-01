import { handleAvailability } from "@/lib/api/availability";

type Context = { params: Promise<{ userId: string }> };

function availability(request: Request, { params }: Context) {
  return handleAvailability(request, { role: "admin", params });
}

export { availability as GET, availability as POST };
