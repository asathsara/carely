import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError, requireRole } from "@/lib/auth-guard";
import { togglePatientAccountStatus } from "@/lib/services/patient-accounts";
import { ServiceError } from "@/lib/services/service-error";

const statusSchema = z.strictObject({ active: z.boolean() });
const targetSchema = z.string().min(1).max(128);
const headers = { "Cache-Control": "no-store" };

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireRole("admin", request.headers);
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) {
      throw new AuthError("Cross-origin account changes are not allowed.", 403);
    }

    const target = targetSchema.safeParse((await params).id);
    const status = statusSchema.safeParse(await request.json().catch(() => null));
    if (!target.success || !status.success) {
      return NextResponse.json(
        { error: "Invalid account status request." },
        { status: 400, headers }
      );
    }

    const result = await togglePatientAccountStatus(target.data, status.data.active, {
      userId: user.id,
      role: user.role,
    });
    return NextResponse.json(result, { headers });
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof AuthError || error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode, headers }
      );
    }
    console.error("Unable to update patient account status.");
    return NextResponse.json(
      { error: "Unable to update account status." },
      { status: 500, headers }
    );
  }
}
