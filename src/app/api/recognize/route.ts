import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      ok: false,
      reason: "not_configured",
      acrId: null,
      offsetMs: null,
    },
    { status: 503 }
  );
}
