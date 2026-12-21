import type { Metadata } from "next";
import LandingPage from "./landing/LandingPage";

export const metadata: Metadata = {
  title: "Langfens — Interactive AI IELTS Study Studio",
  description:
    "Start free on Langfens: 4-skill IELTS practice, Conversational AI Tutor, phoneme-level Read-Aloud pronunciation analysis, and RAG-grounded Writing & Grammar feedback.",
  openGraph: {
    title: "Langfens — Interactive AI IELTS Study Studio",
    description:
      "4-skill IELTS preparation with Conversational AI Tutor, acoustic phoneme diagnostics, and multi-agent practice.",
    siteName: "Langfens",
    type: "website",
    images: [{ url: "/logo.png", alt: "Langfens AI IELTS Study Studio" }],
  },
};

export default function Page() {
  return <LandingPage />;
}
