"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

const Lottie = dynamic(() => import("lottie-react"), {
  ssr: false,
  loading: () => <div className="w-full h-full" aria-hidden="true" />,
});

let cachedSleepPenguinData: Record<string, unknown> | null = null;
let sleepPenguinPromise: Promise<Record<string, unknown> | null> | null = null;

function loadSleepPenguin(): Promise<Record<string, unknown> | null> {
  if (cachedSleepPenguinData) return Promise.resolve(cachedSleepPenguinData);
  if (!sleepPenguinPromise) {
    sleepPenguinPromise = fetch("/animation/sleepPenguin.json")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data === "object") {
          cachedSleepPenguinData = data as Record<string, unknown>;
          return cachedSleepPenguinData;
        }
        return null;
      })
      .catch(() => null)
      .finally(() => {
        if (!cachedSleepPenguinData) sleepPenguinPromise = null;
      });
  }
  return sleepPenguinPromise;
}

export default function SleepPenguinMini() {
  const [animationData, setAnimationData] = useState<Record<string, unknown> | null>(
    cachedSleepPenguinData
  );

  useEffect(() => {
    if (animationData) return;
    let active = true;
    void loadSleepPenguin().then((data) => {
      if (active && data) setAnimationData(data);
    });
    return () => {
      active = false;
    };
  }, [animationData]);

  return (
    <div className="w-10 h-10 flex items-center justify-center pointer-events-none bg-transparent" aria-hidden="true">
      {animationData ? <Lottie animationData={animationData} loop autoplay /> : null}
    </div>
  );
}
