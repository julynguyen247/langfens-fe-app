"use client";

import { motion } from "framer-motion";

interface Props {
  studentBand: number;
  stepUpBand: number;
  targetBand: number;
}

export function BandProgressIndicator({ studentBand, stepUpBand, targetBand }: Props) {
  const safeStudent = Number.isFinite(studentBand) ? Math.max(0, studentBand) : 0;
  const safeStepUp = Number.isFinite(stepUpBand) ? Math.max(0, stepUpBand) : safeStudent;
  const safeTarget = Number.isFinite(targetBand) ? Math.max(0, targetBand) : safeStudent + 0.5;
  const progressPct =
    safeTarget <= 0
      ? 0
      : safeStudent >= safeTarget
        ? 100
        : Math.max(0, Math.min((safeStudent / safeTarget) * 100, 100));
  const stepUpPct =
    safeTarget > 0 && safeStepUp > safeStudent && safeStepUp < safeTarget
      ? Math.max(0, Math.min((safeStepUp / safeTarget) * 100, 100))
      : null;

  return (
    <div
      className="duo-card p-5 sm:p-6"
      data-testid="band-progress-indicator"
    >
      <p className="text-xs font-bold uppercase tracking-wide text-[#64748B] mb-4">
        Band Progress
      </p>

      <div className="flex items-end justify-between gap-2">
        <Milestone
          label="You"
          band={studentBand}
          colorClass="text-[#2563EB]"
          emphasis
        />
        <Arrow />
        <Milestone
          label="Next step"
          band={stepUpBand}
          colorClass="text-[#B45309]"
        />
        <Arrow />
        <Milestone
          label="Target"
          band={targetBand}
          colorClass="text-[#15803D]"
        />
      </div>

      <div className="relative mt-5">
        <div className="duo-progress-track">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#58CC02] duo-progress-shine"
            initial={{ width: 0 }}
            animate={{ width: `${progressPct}%` }}
            transition={{ duration: 0.8, delay: 0.2, ease: "easeOut" }}
          />
        </div>
        {stepUpPct !== null && (
          <div className="absolute inset-0 pointer-events-none">
            <div
              className="absolute top-0 h-3.5 w-0.5 bg-[#64748B]"
              style={{ left: `${stepUpPct}%`, transform: "translateX(-1px)" }}
              aria-hidden="true"
            />
          </div>
        )}
      </div>
    </div>
  );
}

function Milestone({
  label,
  band,
  colorClass,
  emphasis = false,
}: {
  label: string;
  band: number;
  colorClass: string;
  emphasis?: boolean;
}) {
  return (
    <div className="flex flex-col items-center flex-1">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B] mb-1">
        {label}
      </p>
      <span
        className={`${colorClass} ${emphasis ? "text-3xl" : "text-2xl"} font-bold tabular-nums`}
      >
        {Number.isFinite(band) ? band.toFixed(1) : "—"}
      </span>
    </div>
  );
}

function Arrow() {
  return (
    <span className="pb-2 text-[#64748B]" aria-hidden="true">
      <svg
        width={16}
        height={16}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M5 12h14" />
        <path d="m12 5 7 7-7 7" />
      </svg>
    </span>
  );
}
