"use client";

import dynamic from "next/dynamic";
import { getToken, isTokenExpired } from "@/utils/cookie";

// Dynamically import 3D Langfens AI IELTS Study Studio — SSR disabled
const LangfensVisualizer = dynamic(() => import("./LangfensVisualizer"), {
  ssr: false,
});

export default function LandingPage() {
  const handleCTA = () => {
    const token = getToken();
    window.location.assign(token && !isTokenExpired(token) ? "/home" : "/auth/register");
  };

  return <LangfensVisualizer onCTA={handleCTA} />;
}
