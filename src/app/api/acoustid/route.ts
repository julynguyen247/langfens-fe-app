import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      ok: false,
      reason: "not_configured",
      match: null,
    },
    { status: 503 }
  );
}
