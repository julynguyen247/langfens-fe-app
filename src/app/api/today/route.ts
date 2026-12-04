import { NextResponse } from "next/server";
import todayData from "@/data/today.json";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ...todayData,
    day: new Date().toISOString().slice(0, 10),
  });
}
