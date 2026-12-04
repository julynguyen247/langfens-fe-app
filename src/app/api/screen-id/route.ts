import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      ok: false,
      reason: "not_configured",
      title: null,
      artist: null,
      confidence: 0,
    },
    { status: 503 }
  );
}
