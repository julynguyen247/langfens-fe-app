"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function ReadingPaperRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace("/admin/generate"); }, [router]);

  return <Link href="/admin/generate" className="inline-block p-6 text-sm font-semibold text-[#2563EB] hover:text-[#1D4ED8] hover:underline">Open AI Exam Generation</Link>;
}
