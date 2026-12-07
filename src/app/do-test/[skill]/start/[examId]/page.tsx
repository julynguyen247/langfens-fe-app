"use client";

import { useState, useCallback, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { startAttempt } from "@/services/attempts";
import { getPublicExams } from "@/services/exams";
import { getWritingExamById, startWritingExam } from "@/services/writing";
import * as speakingService from "@/services/speaking";
import { useAttemptStore } from "@/stores/useAttemptStore";
import { SkillBadge } from "@/components/ui/SkillBadge";
import { apisExam } from "@/utils/api.customize";

type Skill = "reading" | "listening" | "writing" | "speaking";

type ExamOverview = {
  title?: string;
  durationMin?: number;
  totalQuestions?: number;
  minWords?: number;
  unitLabel?: string;
  formatLabel?: string;
};

const SKILL_META: Record<Skill, { label: string; description: string }> = {
  reading: {
    label: "Reading",
    description:
      "Read each passage carefully and answer all questions within the allotted time.",
  },
  listening: {
    label: "Listening",
    description:
      "Listen carefully to each recording and answer the questions as you go. You can use the audio controls to review sections.",
  },
  writing: {
    label: "Writing",
    description:
      "Read the writing prompt carefully and type your response directly in the editor. Aim to meet the recommended word target.",
  },
  speaking: {
    label: "Speaking",
    description:
      "Read the prompt, record or upload your spoken response (up to 3 minutes), and submit for band and pronunciation feedback.",
  },
};

const RULES = [
  "Do not refresh or close the browser during the test.",
  "Review your answers before submitting.",
  "Once submitted, you cannot change your answers.",
  "Ensure a stable internet connection throughout.",
];

export default function StartAttemptPage() {
  const { skill, examId } = useParams() as { skill: Skill; examId: string };
  const router = useRouter();
  const setAttempt = useAttemptStore((s) => s.setAttempt);
  const [loading, setLoading] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [exam, setExam] = useState<ExamOverview | null>(null);

  const meta = SKILL_META[skill] ?? SKILL_META.reading;

  useEffect(() => {
    if (
      skill !== "listening" &&
      skill !== "reading" &&
      skill !== "writing" &&
      skill !== "speaking"
    )
      return;
    let cancelled = false;

    async function loadExamMeta() {
      try {
        if (skill === "speaking") {
          if (typeof speakingService.getSpeakingExamsById !== "function") return;
          const res = await speakingService.getSpeakingExamsById(examId);
          if (cancelled) return;
          const detail = (res as any)?.data?.data ?? (res as any)?.data;
          if (!detail || typeof detail !== "object") return;

          const rawPart = detail.partNumber ?? detail.examType;
          const partNum =
            typeof rawPart === "number"
              ? rawPart >= 1 && rawPart <= 3
                ? rawPart
                : null
              : typeof rawPart === "string"
                ? (() => {
                    const match = rawPart
                      .trim()
                      .match(/^(?:part[\s_-]*)?([123])$/i);
                    return match ? Number(match[1]) : null;
                  })()
                : null;

          setExam({
            title:
              typeof detail.title === "string" && detail.title.trim()
                ? detail.title
                : undefined,
            durationMin:
              typeof detail.durationMin === "number" && detail.durationMin > 0
                ? detail.durationMin
                : undefined,
            formatLabel: partNum ? `Part ${partNum}` : undefined,
          });
          return;
        }

        if (skill === "writing") {
          const res = await getWritingExamById(examId);
          if (cancelled) return;
          const detail = (res as any)?.data?.data ?? (res as any)?.data;
          if (!detail || typeof detail !== "object") return;

          const isTask2 =
            detail.examType === 2 ||
            detail.partNumber === 2 ||
            Number(detail.minWords) >= 250 ||
            /task[\s_-]*2/i.test(`${detail.examType ?? ""} ${detail.slug ?? ""} ${detail.title ?? ""}`);
          const minWords =
            typeof detail.minWords === "number" && detail.minWords > 0
              ? detail.minWords
              : isTask2
                ? 250
                : 150;
          const durationMin =
            typeof detail.durationMin === "number" && detail.durationMin > 0
              ? detail.durationMin
              : minWords >= 250
                ? 40
                : 20;

          setExam({
            title: typeof detail.title === "string" && detail.title.trim() ? detail.title : undefined,
            durationMin,
            minWords,
            unitLabel:
              typeof detail.unitLabel === "string" && detail.unitLabel.trim()
                ? detail.unitLabel
                : minWords >= 250
                  ? "Task 2"
                  : "Task 1",
          });
          return;
        }

        const res = await getPublicExams(1, 500);
        if (cancelled) return;
        const list = (res as any)?.data?.data ?? (res as any)?.data ?? [];
        const match = Array.isArray(list)
          ? list.find((item: any) => String(item?.id) === String(examId))
          : null;
        if (!match) return;

        const baseDuration =
          typeof match.durationMin === "number" && match.durationMin > 0
            ? match.durationMin
            : undefined;
        const baseTotal =
          typeof match.questionCount === "number" && match.questionCount > 0
            ? match.questionCount
            : typeof match.totalQuestions === "number" && match.totalQuestions > 0
              ? match.totalQuestions
              : undefined;

        setExam({
          title: typeof match.title === "string" ? match.title : undefined,
          durationMin: baseDuration,
          totalQuestions: baseTotal,
        });

        if (typeof match.slug === "string" && match.slug.trim()) {
          const detailRes = await apisExam
            .get(`/public/exam/getby/${encodeURIComponent(match.slug)}`)
            .catch(() => null);
          if (cancelled || !detailRes) return;
          const detail = (detailRes as any)?.data?.data ?? (detailRes as any)?.data;
          if (!detail || typeof detail !== "object") return;

          const sections = Array.isArray(detail.sections) ? detail.sections : [];
          const allQs = sections.flatMap((s: any) => [
            ...(Array.isArray(s?.questions) ? s.questions : []),
            ...(Array.isArray(s?.questionGroups)
              ? s.questionGroups.flatMap((g: any) =>
                  Array.isArray(g?.questions) ? g.questions : []
                )
              : []),
          ]);
          const uniqueIds = new Set(allQs.map((q: any) => q?.id).filter(Boolean));
          const maxEndIdx = sections
            .flatMap((s: any) => (Array.isArray(s?.questionGroups) ? s.questionGroups : []))
            .reduce((max: number, g: any) => Math.max(max, Number(g?.endIdx ?? 0)), 0);
          const computedCount = Math.max(uniqueIds.size || allQs.length, maxEndIdx);

          setExam((prev) => ({
            title:
              (typeof detail.title === "string" && detail.title) || prev?.title,
            durationMin:
              typeof detail.durationMin === "number" && detail.durationMin > 0
                ? detail.durationMin
                : prev?.durationMin,
            totalQuestions:
              computedCount > 0 ? computedCount : prev?.totalQuestions,
          }));
        }
      } catch {
        // Metadata is supplementary; starting the attempt still works without it.
      }
    }

    void loadExamMeta();
    return () => {
      cancelled = true;
    };
  }, [skill, examId]);

  const durationLabel =
    exam?.durationMin && exam.durationMin > 0
      ? `${exam.durationMin} min`
      : undefined;
  const totalQuestions =
    exam?.totalQuestions && exam.totalQuestions > 0
      ? exam.totalQuestions
      : undefined;
  const questionsLabel = totalQuestions
    ? `${totalQuestions} ${totalQuestions === 1 ? "question" : "questions"}`
    : undefined;
  const wordTargetLabel =
    exam?.minWords && exam.minWords > 0
      ? `${exam.minWords}+ words`
      : undefined;
  const formatLabel = exam?.formatLabel?.trim() || undefined;
  const secondaryMetaLabel = wordTargetLabel ?? questionsLabel ?? formatLabel;
  const secondaryMetaHeading = wordTargetLabel
    ? exam?.unitLabel
      ? `${exam.unitLabel} target`
      : "Word target"
    : "Format";

  const handleBeginTest = useCallback(async () => {
    setLoading(true);
    setStartError(null);
    try {
      if (skill === "reading" || skill === "listening") {
        const res = await startAttempt(examId);
        const payload = res?.data?.data ?? res?.data;
        const attemptId: string | undefined =
          payload?.attemptId ?? payload?.id;

        if (!attemptId) throw new Error("Missing attemptId");

        setAttempt({ ...payload, attemptId });
        router.replace(`/do-test/${skill}/${attemptId}`);
        return;
      }

      if (skill === "writing") {
        const res = await startWritingExam(examId);
        const payload = res?.data?.data ?? res?.data;
        const writingExamId: string = payload?.id ?? examId;

        for (const id of new Set([examId, writingExamId])) {
          try {
            const draftKey = `writing-draft:${id}`;
            const raw = localStorage.getItem(draftKey);
            if (!raw) continue;
            const parsed = JSON.parse(raw) as {
              answer?: unknown;
              deadlineMs?: unknown;
              jobId?: unknown;
            };
            const isEmpty =
              typeof parsed?.answer !== "string" || parsed.answer.trim().length === 0;
            const isExpired =
              typeof parsed?.deadlineMs === "number" &&
              parsed.deadlineMs > 0 &&
              parsed.deadlineMs <= Date.now();
            if (isEmpty && isExpired && !parsed?.jobId) {
              localStorage.removeItem(draftKey);
            }
          } catch {
            // ignore storage / parse errors
          }
        }

        setAttempt({
          ...payload,
          examId: writingExamId,
          attemptId: writingExamId,
        });
        router.replace(`/do-test/${skill}/${writingExamId}`);
        return;
      }

      if (skill === "speaking") {
        const res = await speakingService.startSpeakingExam(examId);
        const payload = res?.data?.data ?? res?.data;
        const speakingExamId: string = payload?.id ?? examId;

        setAttempt({ ...payload, examId: speakingExamId, attemptId: speakingExamId });
        router.replace(`/do-test/${skill}/${speakingExamId}`);
        return;
      }

      throw new Error("Unknown skill");
    } catch (e) {
      console.error(e);
      setStartError("We could not start this test right now. Please try again or go back.");
    } finally {
      setLoading(false);
    }
  }, [skill, examId, router, setAttempt]);

  return (
    <div className="bg-[var(--background)] min-h-screen flex items-center justify-center px-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="w-full max-w-lg"
      >
        <div
          className="rounded-[2rem] border-[3px] border-[var(--border)] p-8 bg-white"
        >
          {/* Back link + Skill badge */}
          <div className="mb-6 flex items-center justify-between gap-3">
            <SkillBadge skill={skill in SKILL_META ? skill : "reading"} size="lg" />
            <Link
              href={
                skill === "speaking"
                  ? "/practice/speaking"
                  : skill === "listening"
                    ? "/practice/listening"
                    : skill === "reading"
                      ? "/practice/reading"
                      : "/practice"
              }
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#64748B] hover:text-[#0F172A] transition-colors"
            >
              <svg
                width={15}
                height={15}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m15 18-6-6 6-6" />
              </svg>
              {skill === "listening"
                ? "Back to Listening Practice"
                : "Back to Practice Hub"}
            </Link>
          </div>

          {/* Exam title */}
          <h1
            className="text-2xl font-bold text-[var(--text-heading)] mb-2"
            style={{ fontFamily: "var(--font-heading)" }}
          >
            {exam?.title || `${meta.label} Test`}
          </h1>

          {/* Description */}
          <p
            className="text-base text-[var(--text-body)] mb-6"
            style={{ fontFamily: "var(--font-body)" }}
          >
            {meta.description}
          </p>

          {/* Duration + question count / word target (only when loaded from actual exam metadata) */}
          {(durationLabel || secondaryMetaLabel) && (
            <div className="flex items-center gap-6 mb-6">
              {durationLabel && (
                <div>
                  <p className="text-sm text-[var(--text-muted)] mb-0.5">
                    Duration
                  </p>
                  <p
                    className="text-lg font-semibold tabular-nums text-[var(--foreground)]"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {durationLabel}
                  </p>
                </div>
              )}
              {durationLabel && secondaryMetaLabel && (
                <div
                  className="w-px h-8 bg-[var(--border)]"
                  aria-hidden="true"
                />
              )}
              {secondaryMetaLabel && (
                <div>
                  <p className="text-sm text-[var(--text-muted)] mb-0.5">
                    {secondaryMetaHeading}
                  </p>
                  <p
                    className="text-lg font-semibold tabular-nums text-[var(--foreground)]"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {secondaryMetaLabel}
                  </p>
                </div>
              )}
            </div>
          )}

          {skill === "listening" && (
            <div className="mb-4 rounded-xl border-2 border-[#BAE6FD] bg-[#F0F9FF] px-4 py-2.5 text-xs font-medium leading-relaxed text-[#0369A1]">
              Tip: Check your volume or plug in headphones before starting. You can pause, seek, and replay recordings during practice.
            </div>
          )}

          {/* Rules / instructions - collapsible */}
          <div className="mb-8">
            <button
              type="button"
              onClick={() => setRulesOpen((prev) => !prev)}
              className="w-full flex items-center justify-between text-left py-3 px-4 rounded-xl border-[2px] border-[var(--border)] bg-[var(--primary-light)] text-[var(--primary-dark)] font-semibold text-sm transition-colors hover:bg-[var(--primary-light)]/80"
              style={{ fontFamily: "var(--font-body)" }}
            >
              <span>Rules and instructions</span>
              <span
                className="inline-block transition-transform duration-200"
                style={{
                  transform: rulesOpen ? "rotate(180deg)" : "rotate(0deg)",
                }}
              >
                &#9662;
              </span>
            </button>
            <motion.div
              initial={false}
              animate={{
                height: rulesOpen ? "auto" : 0,
                opacity: rulesOpen ? 1 : 0,
              }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              className="overflow-hidden"
            >
              <ul className="mt-3 space-y-2 px-4">
                {RULES.map((rule, i) => (
                  <li
                    key={i}
                    className="text-sm text-[var(--text-body)] flex items-start gap-2"
                    style={{ fontFamily: "var(--font-body)" }}
                  >
                    <span
                      className="inline-block min-w-[20px] h-5 text-center rounded-full bg-[var(--primary-light)] text-[var(--primary)] text-xs font-bold leading-5"
                      style={{ fontFamily: "var(--font-mono)" }}
                    >
                      {i + 1}
                    </span>
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            </motion.div>
          </div>

          {startError && (
            <div
              role="alert"
              className="mb-6 rounded-[14px] border-2 border-[#FDA4AF] bg-[#FFF1F2] px-4 py-3 text-sm font-semibold text-[#B91C1C] shadow-[0_2px_0_#FECDD3]"
            >
              {startError}
            </div>
          )}

          {/* Begin Test / Back actions */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            {startError && (
              <button
                type="button"
                onClick={() => router.back()}
                className="duo-btn-secondary inline-flex h-12 items-center justify-center px-6 text-sm"
              >
                Go Back
              </button>
            )}
            <motion.button
              type="button"
              onClick={handleBeginTest}
              disabled={loading}
              whileHover={loading ? {} : { y: -2 }}
              whileTap={loading ? {} : { scale: 0.98 }}
              className={`px-12 py-4 text-lg rounded-full bg-[var(--primary)] text-white border-[2px] border-[var(--primary-dark)] font-bold transition-all duration-150 ${
                loading
                  ? "opacity-70 cursor-not-allowed"
                  : "hover:bg-[var(--primary-hover)]"
              }`}
              style={{ fontFamily: "var(--font-heading)" }}
            >
              {loading ? (
                <span className="flex items-center gap-3">
                  <span className="h-5 w-5 animate-spin rounded-full border-[3px] border-blue-200 border-t-white" />
                  Starting...
                </span>
              ) : startError ? (
                "Try Again"
              ) : (
                "Begin Test"
              )}
            </motion.button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
