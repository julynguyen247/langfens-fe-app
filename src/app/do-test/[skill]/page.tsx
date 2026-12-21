import { redirect } from "next/navigation";

const VALID_SKILLS = new Set(["reading", "listening", "writing", "speaking"]);

export default async function Page({
  params,
}: {
  params: Promise<{ skill: string }>;
}) {
  const { skill } = await params;
  const normalized = skill?.toLowerCase();
  if (normalized && VALID_SKILLS.has(normalized)) {
    redirect(`/practice/${normalized}`);
  }
  redirect("/practice");
}
