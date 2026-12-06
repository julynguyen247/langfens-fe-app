import type { Metadata } from "next";
import { JetBrains_Mono, Nunito } from "next/font/google";
import "./globals.css";
import AppShell from "./AppShell";
import { Suspense } from "react";
import LoadingLayer from "@/components/LoadingLayer";

const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Langfens — AI-Powered IELTS Learning & Multi-Agent Practice",
    template: "%s | Langfens",
  },
  description:
    "Master IELTS Reading, Listening, Writing, and Speaking with an evidence-grounded Conversational AI Tutor, phoneme-level pronunciation diagnostics, and multi-agent exam practice.",
  applicationName: "Langfens",
  keywords: [
    "Langfens",
    "IELTS",
    "AI English Tutor",
    "Pronunciation Diagnostics",
    "IELTS Speaking",
    "IELTS Writing",
    "IELTS Reading",
    "IELTS Listening",
    "Multi-Agent Practice",
  ],
  authors: [{ name: "Langfens Team (UIT KLTN0127)" }],
  openGraph: {
    title: "Langfens — AI-Powered IELTS Learning & Multi-Agent Practice",
    description:
      "Evidence-grounded Conversational AI Tutor, acoustic phoneme pronunciation feedback, and multi-agent IELTS preparation across all 4 skills.",
    siteName: "Langfens",
    type: "website",
    images: [{ url: "/logo.png", alt: "Langfens IELTS Learning Platform" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Langfens — AI-Powered IELTS Learning & Multi-Agent Practice",
    description:
      "Master IELTS Reading, Listening, Writing, and Speaking with Langfens AI Tutor and phoneme-level pronunciation diagnostics.",
    images: ["/logo.png"],
  },
  icons: {
    icon: "/langfens.svg",
    shortcut: "/langfens.svg",
    apple: "/logo.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning className={`${nunito.variable} ${jetbrainsMono.variable}`}>
      <head />
      <body
        className="academic-ui antialiased font-sans text-[var(--foreground)] bg-[var(--background)]"
        suppressHydrationWarning
      >
        <Suspense
          fallback={
            <div className="fixed inset-0 flex items-center justify-center bg-[var(--surface)] text-[var(--text-muted)]">
              Loading Langfens...
            </div>
          }
        >
          <AppShell>{children}</AppShell>
        </Suspense>
        <LoadingLayer />
      </body>
    </html>
  );
}
