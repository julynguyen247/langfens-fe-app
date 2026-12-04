"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { getPublicExams, getExamsByQuestionType } from "@/services/exams";
import { getWritingExams } from "@/services/writing";
import { getSpeakingExams } from "@/services/speaking";
import { useUserStore } from "@/stores/userStore";
import PracticeBank, { PracticeItem } from "@/components/PracticeBank";
import { PracticePageHeader } from "@/components/practice/PracticePageHeader";

function detectSkillFromSlug(
  slug: string
): "reading" | "listening" | "writing" | "speaking" | "unknown" {
  const s = slug.toLowerCase();
  if (s.includes("reading")) return "reading";
  if (s.includes("listening")) return "listening";
  if (s.includes("writing")) return "writing";
  if (s.includes("speaking")) return "speaking";
  return "unknown";
}

// Skill metadata
const SKILL_META: Record<string, { title: string; description: string }> = {
  reading: {
    title: "Reading Quests",
    description: "Improve your comprehension and scanning techniques",
  },
  listening: {
    title: "Listening Quests",
    description: "Enhance your audio comprehension skills",
  },
  writing: {
    title: "Writing Quests",
    description: "Master essay structure and task responses",
  },
  speaking: {
    title: "Speaking Quests",
    description: "Build confidence with interview simulations",
  },
};

export default function GroupPage() {
  const { group } = useParams<{ group: string }>();
  const sp = useSearchParams();
  const itemParam = sp.get("item") ?? "";
  const { user } = useUserStore();
  const [items, setItems] = useState<PracticeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [questionTypesFilter, setQuestionTypesFilter] = useState<string[]>([]);

  const groupId = String(group || "").toLowerCase();
  const skillMeta = SKILL_META[groupId] || SKILL_META.reading;

  const fetchExams = useCallback(async (types: string[]) => {
    setLoading(true);
    try {
      if (groupId === "writing") {
        const res = await getWritingExams();
        setItems(
          (res as any).data.data.map((item: any) => ({
            id: item.id,
            title: item.title,
            summary: item.taskText ?? "",
            imageUrl: item.imageUrl,
            thumb: undefined,
            attempts:
              typeof item.attempts === "number"
                ? item.attempts
                : typeof item.attemptCount === "number"
                  ? item.attemptCount
                  : undefined,
            done: false,
            skill: "writing",
            slug: item.slug ?? "",
            tags: (item.tag ?? "")
              .split(",")
              .map((t: string) => t.trim())
              .filter(Boolean),
            examType: item.examType,
          }))
        );
        return;
      }

      if (groupId === "speaking") {
        const res = await getSpeakingExams();
        setItems(
          (res as any).data.data.map((item: any) => ({
            id: item.id,
            title: item.title,
            summary: item.taskText ?? "",
            thumb: undefined,
            imageUrl: item.imageUrl,
            attempts:
              typeof item.attempts === "number"
                ? item.attempts
                : typeof item.attemptCount === "number"
                  ? item.attemptCount
                  : undefined,
            done: false,
            skill: "speaking",
            slug: item.slug ?? "",
            tags: (item.tag ?? "")
              .split(",")
              .map((t: string) => t.trim())
              .filter(Boolean),
            examType: item.examType,
          }))
        );
        return;
      }

      // For reading/listening
      let examsData;
      if (types.length > 0) {
        const res = await getExamsByQuestionType(types.join(","), 1, 500);
        examsData = (res as any).data?.data ?? [];
      } else {
        const res = await getPublicExams(1, 500, { category: "IELTS" });
        examsData = (res as any).data?.data ?? [];
      }

      setItems(
        examsData.map((item: any) => ({
          ...item,
          skill: detectSkillFromSlug(item.slug),
        }))
      );
    } catch (e) {
      console.error("Error loading exams:", e);
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    fetchExams(questionTypesFilter);
  }, [groupId, questionTypesFilter, fetchExams]);

  const handleQuestionTypesChange = useCallback((types: string[]) => {
    setQuestionTypesFilter(types);
  }, []);

  const filtered = useMemo(() => {
    if (groupId === "writing" || groupId === "speaking") {
      let base = items;
      if (itemParam) {
        const keyword = itemParam.toLowerCase().replace(/writing_?/gi, "").replace(/speaking_?/gi, "");
        if (keyword) {
          const partMatch = keyword.match(/(?:part|task)_?([123])/);
          if (partMatch) {
            const taskNum = Number(partMatch[1]);
            base = base.filter((it: any) => it.examType === taskNum);
          } else {
            base = base.filter((it: any) => it.slug?.toLowerCase().includes(keyword));
          }
        }
      }
      return base;
    }

    // Filter by skill using slug (reading/listening)
    return items.filter((it: any) => detectSkillFromSlug(it.slug) === groupId);
  }, [items, groupId, itemParam]);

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
            Please log in to access the practice board.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      <PracticePageHeader
        skill={groupId as "reading" | "listening" | "writing" | "speaking"}
        title={skillMeta.title}
        description={skillMeta.description}
      />

      {/* Quest Cards */}
      <PracticeBank
        items={filtered}
        pageSize={9}
        skill={groupId}
        onQuestionTypesChange={handleQuestionTypesChange}
        loading={loading}
      />
    </div>
  );
}
