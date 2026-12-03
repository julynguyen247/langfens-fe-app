import { Fredoka, JetBrains_Mono, Nunito } from "next/font/google";
import "./globals.css";
import AppShell from "./AppShell";
import { Suspense } from "react";
import LoadingLayer from "@/components/LoadingLayer";

const fredoka = Fredoka({
  variable: "--font-fredoka",
  subsets: ["latin", "latin-ext"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
});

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

export const metadata = {
  title: "Langfens",
  icons: {
    icon: "/langfens.svg",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning className={`${fredoka.variable} ${nunito.variable} ${jetbrainsMono.variable}`}>
      <head />
      <body
        className="antialiased font-sans text-[var(--foreground)] bg-[var(--background)]"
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
