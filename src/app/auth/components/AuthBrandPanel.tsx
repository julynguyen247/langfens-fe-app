"use client";

import Link from "next/link";
import PenguinLottie from "@/components/PenguinLottie";
import { motion } from "framer-motion";

export function AuthBrandPanel({ description }: { description: string }) {
  return (
    <div className="relative lg:w-[40%] bg-[#EFF6FF] border-b-2 lg:border-b-0 lg:border-r-2 border-[#BFDBFE] flex flex-col items-center justify-center pt-5 pb-8 px-6 lg:py-12">
      <Link
        href="/"
        className="self-start mb-2 lg:mb-0 lg:absolute lg:top-6 lg:left-6 min-h-[36px] inline-flex items-center gap-1 rounded-full px-3 text-xs sm:text-sm font-semibold text-[#1E40AF] hover:bg-white/75 hover:text-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 transition-colors"
      >
        ← Back to home
      </Link>
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="flex flex-col items-center"
      >
        <Link
          href="/"
          className="group flex flex-col items-center rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 focus-visible:ring-offset-4 focus-visible:ring-offset-[#EFF6FF]"
        >
          <div className="w-24 h-24 lg:w-32 lg:h-32 flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-[1.03]">
            <PenguinLottie className="w-full h-full" />
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-[#1E40AF] group-hover:text-[#1D4ED8] mt-4 text-center transition-colors">
            Langfens
          </h2>
        </Link>
        <p className="text-sm lg:text-base text-[#334155] mt-2 text-center max-w-xs">
          {description}
        </p>
      </motion.div>
    </div>
  );
}
