"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function ReadingPaperRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace("/admin/generate"); }, [router]);

  return <Link href="/admin/generate" className="p-6 text-indigo-300">Open AI Exam Generation</Link>;
}
