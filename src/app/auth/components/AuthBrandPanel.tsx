"use client";

import PenguinLottie from "@/components/PenguinLottie";
import { motion } from "framer-motion";

export function AuthBrandPanel({ description }: { description: string }) {
  return (
    <div className="lg:w-[40%] bg-[#EFF6FF] border-b-2 lg:border-b-0 lg:border-r-2 border-[#BFDBFE] flex flex-col items-center justify-center py-8 px-6 lg:py-12">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="flex flex-col items-center"
      >
        <div className="w-24 h-24 lg:w-32 lg:h-32 flex items-center justify-center shrink-0">
          <PenguinLottie className="w-full h-full" />
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-[#1E40AF] mt-4 text-center">
          Langfens
        </h2>
        <p className="text-sm lg:text-base text-[#334155] mt-2 text-center max-w-xs">
          {description}
        </p>
      </motion.div>
    </div>
  );
}
