"use client";

import { motion } from "framer-motion";
import type { ContinueLearningCardProps, Skill } from "../types";

const skillConfig: Record<Skill, { color: string; text: string; btn: string }> = {
  Reading: {
    color: "border-l-blue-600",
    text: "text-blue-600",
    btn: "bg-blue-600 hover:bg-blue-700",
  },
  Listening: {
    color: "border-l-blue-500",
    text: "text-blue-600",
    btn: "bg-blue-500 hover:bg-blue-600",
  },
  Writing: {
    color: "border-l-sky-600",
    text: "text-sky-600",
    btn: "bg-sky-600 hover:bg-sky-700",
  },
  Speaking: {
    color: "border-l-sky-500",
    text: "text-sky-600",
    btn: "bg-sky-500 hover:bg-sky-600",
  },
};

export default function ContinueLearningCard({
  lastAttempt,
  weakestSkill,
  onStartPractice,
}: ContinueLearningCardProps) {
  const title = lastAttempt
    ? `Continue ${lastAttempt.title}`
    : weakestSkill
    ? `Improve ${weakestSkill}`
    : "Start Your Journey";

  const subtitle = lastAttempt
    ? `${lastAttempt.skill} practice`
    : weakestSkill
    ? `Focus on ${weakestSkill}`
    : "Begin your IELTS preparation";

  const skill = lastAttempt?.skill || weakestSkill || "Reading";
  const config = skillConfig[skill];

  return (
    <motion.section
      className={`relative bg-white border-[3px] border-slate-200 border-l-[4px] ${config.color} rounded-[1.5rem] p-6`}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.4, duration: 0.4 }}
    >
      <h2 className="text-lg font-bold text-slate-800 mb-1">{title}</h2>
      <p className="text-sm text-slate-500 mb-4">{subtitle}</p>

      {/* CTA Button */}
      <motion.button
        onClick={onStartPractice}
        className={`w-full ${config.btn} text-white font-semibold py-3 px-6 rounded-full border-[2px] border-[var(--primary-dark)] active:scale-[0.98] transition-all`}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
      >
        Start Practice
      </motion.button>
    </motion.section>
  );
}
