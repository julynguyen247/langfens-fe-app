"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

const Lottie = dynamic(() => import("lottie-react"), {
  ssr: false,
  loading: () => <div className="w-full h-full" aria-hidden="true" />,
});

let cachedPenguinData: Record<string, unknown> | null = null;
let penguinFetchPromise: Promise<Record<string, unknown> | null> | null = null;

function loadPenguinAnimation(): Promise<Record<string, unknown> | null> {
  if (cachedPenguinData) return Promise.resolve(cachedPenguinData);
  if (!penguinFetchPromise) {
    penguinFetchPromise = fetch("/animation/penguin.json")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data === "object") {
          cachedPenguinData = data as Record<string, unknown>;
          return cachedPenguinData;
        }
        return null;
      })
      .catch(() => null)
      .finally(() => {
        if (!cachedPenguinData) penguinFetchPromise = null;
      });
  }
  return penguinFetchPromise;
}

export default function PenguinLottie() {
  const [animationData, setAnimationData] = useState<Record<string, unknown> | null>(
    cachedPenguinData
  );

  useEffect(() => {
    if (animationData) return;
    let active = true;
    void loadPenguinAnimation().then((data) => {
      if (active && data) setAnimationData(data);
    });
    return () => {
      active = false;
    };
  }, [animationData]);

  return (
    <div className="w-24 h-24 sm:w-28 sm:h-28" aria-hidden="true">
      {animationData ? <Lottie animationData={animationData} loop autoplay /> : null}
    </div>
  );
}
