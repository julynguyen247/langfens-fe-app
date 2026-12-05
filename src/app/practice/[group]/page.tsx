"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { getPublicExams } from "@/services/exams";
import { getWritingExams, getWritingHistory } from "@/services/writing";
import { getSpeakingExams, getSpeakingHistory } from "@/services/speaking";
import { getAttempt, getPublicExamStats } from "@/services/attempts";
import { scaledPercentToIeltsBand } from "@/lib/attemptDisplay";
import { useUserStore } from "@/stores/userStore";
import PracticeBank, { type PracticeItem } from "@/components/PracticeBank";
import { PracticePromoBanner } from "@/components/practice/PracticePromoBanner";
import {
  buildPracticeUrl,
  classifyPracticeItem,
  matchesSourceFilter,
  normalizeSkillId,
  parsePracticeSearchParams,
  resolveTopicCoverUrl,
} from "../components/practiceFilters";

function detectSkillFromSlug(
  slug: string
): "reading" | "listening" | "writing" | "speaking" | "unknown" {
  const s = String(slug || "").toLowerCase();
  if (s.includes("reading")) return "reading";
  if (s.includes("listening")) return "listening";
  if (s.includes("writing")) return "writing";
  if (s.includes("speaking")) return "speaking";
  return "unknown";
}

type AttemptSummary = {
  done: boolean;
  count: number;
  lastScore?: number;
};

function mergeAttemptMap(
  skill: "reading" | "listening" | "writing" | "speaking",
  rawHistory: unknown
): Map<string, AttemptSummary> {
  const map = new Map<string, AttemptSummary>();
  const rows: any[] = Array.isArray(rawHistory)
    ? rawHistory
    : Array.isArray((rawHistory as any)?.items)
      ? (rawHistory as any).items
      : [];

  for (const row of rows) {
    const examId = String(row?.examId ?? "").trim();
    if (!examId) continue;

    const status = String(row?.status ?? "").toUpperCase();
    const isFinished =
      skill === "writing" || skill === "speaking"
        ? status !== "IN_PROGRESS" && status !== "STARTED"
        : status === "GRADED" || status === "SUBMITTED" || Boolean(row?.submittedAt);

    let band: number | undefined;
    const directBand = Number(row?.ieltsBand ?? row?.bandScore ?? row?.overallBand);
    if (Number.isFinite(directBand) && directBand > 0 && directBand <= 9) {
      band = directBand;
    } else if (
      (skill === "reading" || skill === "listening") &&
      typeof row?.scorePct === "number" &&
      Number.isFinite(row.scorePct) &&
      row.scorePct > 0
    ) {
      band = scaledPercentToIeltsBand(row.scorePct);
    }

    const prev = map.get(examId);
    map.set(examId, {
      done: (prev?.done ?? false) || isFinished,
      count: (prev?.count ?? 0) + 1,
      lastScore: prev?.lastScore ?? band,
    });
  }

  return map;
}

function buildPublicStatsMap(rawStats: unknown): Map<string, number> {
  const map = new Map<string, number>();
  const rows: any[] = Array.isArray(rawStats) ? rawStats : [];
  for (const row of rows) {
    const id = String(row?.examId ?? "").trim();
    const count = Number(row?.attemptCount ?? 0);
    if (id && Number.isFinite(count) && count > 0) {
      map.set(id, count);
    }
  }
  return map;
}

function parseCleanTags(tagsList: unknown, rawTag: unknown): string[] {
  if (Array.isArray(tagsList) && tagsList.length > 0) {
    return tagsList.map((t) => String(t).trim()).filter(Boolean);
  }
  return String(rawTag ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
}

export default function GroupPage() {
  const { group } = useParams<{ group: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useUserStore();

  const skill = normalizeSkillId(group);
  const filters = useMemo(
    () => parsePracticeSearchParams(searchParams, skill),
    [searchParams, skill]
  );
  const typesKey = filters.types.join(",");

  const [items, setItems] = useState<PracticeItem[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchExams = useCallback(async () => {
    setLoading(true);
    try {
      if (skill === "writing") {
        const [examsRes, histRes] = await Promise.all([
          getWritingExams(),
          getWritingHistory().catch(() => null),
        ]);
        const historyMap = mergeAttemptMap("writing", (histRes as any)?.data?.data);
        const rows = Array.isArray((examsRes as any)?.data?.data)
          ? (examsRes as any).data.data
          : [];

        setItems(
          rows.map((item: any): PracticeItem => {
            const hist = historyMap.get(String(item.id));
            const serverAttempts =
              typeof item.attemptCount === "number" && item.attemptCount > 0
                ? item.attemptCount
                : typeof item.attempts === "number" && item.attempts > 0
                  ? item.attempts
                  : undefined;
            const partNumber =
              typeof item.partNumber === "number"
                ? item.partNumber
                : Number(item.examType) === 1
                  ? 1
                  : Number(item.examType) === 2
                    ? 2
                    : undefined;
            return {
              id: String(item.id),
              title: String(item.title ?? "Untitled Writing Task"),
              summary: String(item.taskText ?? ""),
              imageUrl: resolveTopicCoverUrl(
                {
                  imageUrl: item.imageUrl,
                  title: item.title,
                  slug: item.slug,
                  summary: item.taskText,
                  examType: item.examType,
                  partNumber,
                },
                "writing"
              ),
              attempts: serverAttempts ?? hist?.count,
              done: Boolean(hist?.done),
              lastScore: hist?.lastScore,
              skill: "writing",
              slug: String(item.slug ?? ""),
              level: item.level ?? undefined,
              durationMin:
                typeof item.durationMin === "number" && item.durationMin > 0
                  ? item.durationMin
                  : partNumber === 1
                    ? 20
                    : 40,
              minWords:
                typeof item.minWords === "number" && item.minWords > 0
                  ? item.minWords
                  : partNumber === 1
                    ? 150
                    : 250,
              partNumber,
              unitLabel: item.unitLabel ?? undefined,
              track: item.track ?? undefined,
              sourceName: item.sourceName ?? undefined,
              categoryLabel: item.categoryLabel ?? undefined,
              createdAt: item.updatedAt ?? item.createdAt ?? undefined,
              tags: parseCleanTags(item.tagsList, item.tag),
              examType: item.examType,
            };
          })
        );
        return;
      }

      if (skill === "speaking") {
        const [examsRes, histRes] = await Promise.all([
          getSpeakingExams(),
          getSpeakingHistory().catch(() => null),
        ]);
        const historyMap = mergeAttemptMap("speaking", (histRes as any)?.data?.data);
        const rows = Array.isArray((examsRes as any)?.data?.data)
          ? (examsRes as any).data.data
          : [];

        setItems(
          rows.map((item: any): PracticeItem => {
            const hist = historyMap.get(String(item.id));
            const serverAttempts =
              typeof item.attemptCount === "number" && item.attemptCount > 0
                ? item.attemptCount
                : typeof item.attempts === "number" && item.attempts > 0
                  ? item.attempts
                  : undefined;
            const partNumber =
              typeof item.partNumber === "number"
                ? item.partNumber
                : Number(item.examType) >= 1 && Number(item.examType) <= 3
                  ? Number(item.examType)
                  : undefined;
            return {
              id: String(item.id),
              title: String(item.title ?? "Untitled Speaking Prompt"),
              summary: String(item.taskText ?? ""),
              imageUrl: resolveTopicCoverUrl(
                {
                  imageUrl: item.imageUrl,
                  title: item.title,
                  slug: item.slug,
                  summary: item.taskText,
                  examType: item.examType,
                  partNumber,
                },
                "speaking"
              ),
              attempts: serverAttempts ?? hist?.count,
              done: Boolean(hist?.done),
              lastScore: hist?.lastScore,
              skill: "speaking",
              slug: String(item.slug ?? ""),
              level: item.level ?? undefined,
              durationMin:
                typeof item.durationMin === "number" && item.durationMin > 0
                  ? item.durationMin
                  : partNumber === 2
                    ? 4
                    : 5,
              partNumber,
              unitLabel: item.unitLabel ?? undefined,
              sourceName: item.sourceName ?? undefined,
              categoryLabel: item.categoryLabel ?? undefined,
              createdAt: item.updatedAt ?? item.createdAt ?? undefined,
              tags: parseCleanTags(item.tagsList, item.tag),
              examType: item.examType,
            };
          })
        );
        return;
      }

      // Reading / Listening
      const selectedTypes = typesKey ? typesKey.split(",").filter(Boolean) : [];
      const [examsRes, attemptsRes, statsRes] = await Promise.all([
        getPublicExams(1, 100, {
          category: "IELTS",
          skill: skill.toUpperCase(),
          questionTypes: selectedTypes.length > 0 ? selectedTypes.join(",") : undefined,
        }),
        getAttempt(1, 200).catch(() => null),
        getPublicExamStats().catch(() => null),
      ]);

      const historyMap = mergeAttemptMap(
        skill,
        (attemptsRes as any)?.data?.data ?? (attemptsRes as any)?.data
      );
      const statsMap = buildPublicStatsMap(
        (statsRes as any)?.data?.data ?? (statsRes as any)?.data
      );
      const rawExams = Array.isArray((examsRes as any)?.data?.data)
        ? (examsRes as any).data.data
        : [];

      setItems(
        rawExams
          .filter((item: any) => {
            const resolvedSkill =
              typeof item.skill === "string" && item.skill.trim()
                ? item.skill.trim().toLowerCase()
                : detectSkillFromSlug(item.slug);
            return resolvedSkill === skill;
          })
          .map((item: any): PracticeItem => {
            const id = String(item.id);
            const hist = historyMap.get(id);
            const globalAttempts =
              statsMap.get(id) ??
              (typeof item.attemptCount === "number" && item.attemptCount > 0
                ? item.attemptCount
                : typeof item.attempts === "number" && item.attempts > 0
                  ? item.attempts
                  : undefined);
            const sectionCount =
              typeof item.sectionCount === "number" && item.sectionCount > 0
                ? item.sectionCount
                : undefined;
            const questionCount =
              typeof item.questionCount === "number" && item.questionCount > 0
                ? item.questionCount
                : typeof item.totalQuestions === "number" && item.totalQuestions > 0
                  ? item.totalQuestions
                  : undefined;

            return {
              id,
              title: String(item.title ?? "Untitled Exam"),
              summary: String(item.descriptionMd ?? item.summary ?? ""),
              imageUrl: resolveTopicCoverUrl(
                {
                  imageUrl: item.imageUrl,
                  title: item.title,
                  slug: item.slug,
                  summary: item.descriptionMd ?? item.summary,
                },
                skill
              ),
              attempts: globalAttempts ?? hist?.count,
              done: Boolean(item.done) || Boolean(hist?.done),
              lastScore:
                typeof item.lastScore === "number"
                  ? item.lastScore
                  : hist?.lastScore,
              skill,
              slug: String(item.slug ?? ""),
              level: item.level ?? undefined,
              durationMin:
                typeof item.durationMin === "number" && item.durationMin > 0
                  ? item.durationMin
                  : undefined,
              questionTypes: Array.isArray(item.questionTypes)
                ? item.questionTypes
                : undefined,
              questionTypeLabels: Array.isArray(item.questionTypeLabels)
                ? item.questionTypeLabels
                : undefined,
              tags: Array.isArray(item.tags) ? item.tags : undefined,
              totalQuestions: questionCount,
              passages:
                typeof item.passages === "number"
                  ? item.passages
                  : skill === "reading"
                    ? sectionCount
                    : undefined,
              sections:
                typeof item.sections === "number"
                  ? item.sections
                  : sectionCount,
              examMode: item.examMode ?? undefined,
              partNumber:
                typeof item.partNumber === "number" ? item.partNumber : undefined,
              unitLabel: item.unitLabel ?? undefined,
              track: item.track ?? undefined,
              sourceName: item.sourceName ?? item.source ?? undefined,
              createdAt:
                item.updateAt ?? item.updatedAt ?? item.createdAt ?? undefined,
            };
          })
      );
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [skill, typesKey]);

  useEffect(() => {
    void fetchExams();
  }, [fetchExams]);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      const cls = classifyPracticeItem(item, skill);

      if (filters.mode === "full" && !cls.isFullTest) return false;
      if (filters.mode === "single" && cls.isFullTest) return false;

      if (filters.part) {
        if (String(cls.partNumber ?? "") !== filters.part) return false;
      }

      if (filters.track) {
        if (cls.track && cls.track !== filters.track) return false;
        if (!cls.track) {
          const hay = `${item.level ?? ""} ${item.slug} ${item.title}`.toLowerCase();
          if (filters.track === "GENERAL" && !hay.includes("general")) return false;
          if (filters.track === "ACADEMIC" && hay.includes("general")) return false;
        }
      }

      if (filters.source && !matchesSourceFilter(cls.sourceName, filters.source)) {
        return false;
      }

      // Client-side question-type intersection when multiple types are chosen
      if (
        filters.types.length > 0 &&
        Array.isArray(item.questionTypes) &&
        item.questionTypes.length > 0
      ) {
        const itemTypesUpper = new Set(item.questionTypes.map((t) => t.toUpperCase()));
        const matches = filters.types.some((t) => itemTypesUpper.has(t.toUpperCase()));
        if (!matches) return false;
      }

      return true;
    });
  }, [items, skill, filters]);

  const handleClearFilter = useCallback(
    (key: "mode" | "part" | "track" | "source" | "type" | "all", value?: string) => {
      if (key === "all") {
        router.replace(`/practice/${skill}`, { scroll: false });
        return;
      }
      const next = { ...filters };
      if (key === "mode") {
        next.mode = "all";
        next.part = "";
      } else if (key === "part") {
        next.part = "";
      } else if (key === "track") {
        next.track = "";
      } else if (key === "source") {
        next.source = "";
      } else if (key === "type" && value) {
        next.types = next.types.filter((t) => t !== value);
      }
      router.replace(buildPracticeUrl(skill, next), { scroll: false });
    },
    [filters, router, skill]
  );

  if (!user?.id && !loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="duo-card p-8 text-center max-w-sm">
          <div className="w-12 h-12 rounded-[14px] border-2 border-[#93C5FD] bg-[#EFF6FF] text-[#2563EB] shadow-[0_3px_0_#BFDBFE] flex items-center justify-center mx-auto mb-4">
            <svg
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
          </div>
          <p className="text-base font-extrabold text-[#0F172A] mb-1">
            Login required
          </p>
          <p className="text-sm font-medium text-[#64748B]">
            Please log in to access the practice library.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      <PracticePromoBanner skill={skill} />

      <PracticeBank
        items={filtered}
        pageSize={12}
        skill={skill}
        activeFilters={filters}
        onClearFilter={handleClearFilter}
        loading={loading}
      />
    </div>
  );
}
