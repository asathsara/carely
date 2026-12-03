import { NextResponse } from "next/server";
import { searchPharmacyPrescriptions } from "@/lib/services/prescription";
import { pharmacyError, pharmacyHeaders, requirePharmacist } from "../_shared";

export async function GET(request: Request) {
  try {
    const actor = await requirePharmacist(request);
    const params = new URL(request.url).searchParams;
    const result = await searchPharmacyPrescriptions(
      { q: params.get("q"), page: params.get("page") ?? undefined },
      actor
    );
    return NextResponse.json(result, { headers: pharmacyHeaders });
  } catch (error) {
    return pharmacyError(error);
  }
}
