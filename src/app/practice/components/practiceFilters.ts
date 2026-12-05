import type { SkillId } from "@/components/practice/colors";

export type PracticeMode = "all" | "single" | "full";
export type CompletionFilter = "all" | "todo" | "done";
export type TrackFilter = "" | "ACADEMIC" | "GENERAL";
export type PartFilter = "" | "1" | "2" | "3" | "4";

export type PracticeFilterState = {
  mode: PracticeMode;
  part: PartFilter;
  track: TrackFilter;
  source: string;
  types: string[];
};

export const PRACTICE_SOURCES: Array<{ id: string; label: string }> = [
  { id: "", label: "All" },
  { id: "Langfens Original", label: "Langfens Original" },
  { id: "Cambridge IELTS", label: "Cambridge IELTS" },
  { id: "IELTS Mentor", label: "IELTS Mentor" },
  { id: "Mini IELTS", label: "Mini IELTS" },
  { id: "Recent Actual Tests", label: "Recent Actual Tests" },
];

export const SKILL_ORDER: SkillId[] = [
  "reading",
  "listening",
  "writing",
  "speaking",
];

export const SKILL_UNIT_META: Record<
  SkillId,
  {
    unitLabel: string;
    parts: Array<"1" | "2" | "3" | "4">;
    hasFullTests: boolean;
    hasQuestionTypes: boolean;
    fallbackBadge: string;
  }
> = {
  reading: {
    unitLabel: "Passage",
    parts: ["1", "2", "3"],
    hasFullTests: true,
    hasQuestionTypes: true,
    fallbackBadge: "Reading Practice",
  },
  listening: {
    unitLabel: "Section",
    parts: ["1", "2", "3", "4"],
    hasFullTests: true,
    hasQuestionTypes: true,
    fallbackBadge: "Listening Practice",
  },
  writing: {
    unitLabel: "Task",
    parts: ["1", "2"],
    hasFullTests: false,
    hasQuestionTypes: false,
    fallbackBadge: "Writing Task",
  },
  speaking: {
    unitLabel: "Part",
    parts: ["1", "2", "3"],
    hasFullTests: false,
    hasQuestionTypes: false,
    fallbackBadge: "Speaking Prompt",
  },
};

export type UnitBadgeStyle = {
  label: string;
  bgClass: string;
  borderClass: string;
};

export type PracticeClassification = {
  isFullTest: boolean;
  partNumber: 1 | 2 | 3 | 4 | null;
  track: "ACADEMIC" | "GENERAL" | null;
  sourceName: string;
  unitBadge: UnitBadgeStyle;
};

export type ClassifiableExam = {
  title?: string;
  slug?: string;
  summary?: string;
  level?: string;
  durationMin?: number;
  passages?: number;
  sections?: number;
  totalQuestions?: number;
  examType?: number | string;
  examMode?: string;
  partNumber?: number | null;
  unitLabel?: string;
  track?: string;
  sourceName?: string;
  source?: string;
  imageUrl?: string;
};

const FULL_TEST_RE = /\b(full|complete|40q|mock[\s_-]*test|full[\s_-]*test)\b/i;

export function normalizeSkillId(raw?: string | null): SkillId {
  const s = String(raw || "").trim().toLowerCase();
  if (s === "listening" || s === "writing" || s === "speaking") return s;
  return "reading";
}

export function resolveMediaUrl(url?: string | null): string | undefined {
  const raw = String(url ?? "").trim();
  if (!raw) return undefined;
  if (/^(https?:|data:|blob:)/i.test(raw)) return raw;
  const gateway = (process.env.NEXT_PUBLIC_GATEWAY_URL || "").replace(/\/$/, "");
  if (raw.startsWith("/uploads/") && gateway) {
    return `${gateway}${raw}`;
  }
  return raw;
}

function containsAny(haystack: string, needles: string[]): boolean {
  return needles.some((n) => haystack.includes(n));
}

export function resolveTopicCoverUrl(
  item: {
    imageUrl?: string | null;
    title?: string;
    slug?: string;
    summary?: string;
    examType?: number | string;
    partNumber?: number | null;
  },
  skill: SkillId
): string {
  const explicit = resolveMediaUrl(item.imageUrl);
  if (explicit) return explicit;

  let path: string;
  if (skill === "listening") {
    path = "/uploads/exam-covers/listening-campus.svg";
  } else if (skill === "writing") {
    const isTask1 =
      item.partNumber === 1 ||
      Number(item.examType) === 1 ||
      /task[\s_-]*1|chart|graph|diagram|letter/i.test(`${item.title ?? ""} ${item.slug ?? ""}`);
    path = isTask1
      ? "/uploads/exam-covers/writing-analytics.svg"
      : "/uploads/exam-covers/writing-essay.svg";
  } else if (skill === "speaking") {
    path = "/uploads/exam-covers/speaking-dialogue.svg";
  } else {
    const hay = `${item.title ?? ""} ${item.slug ?? ""} ${item.summary ?? ""}`.toLowerCase();
    if (
      containsAny(hay, [
        "qanat", "ancient", "archaeolog", "roman", "rosetta", "shipbuilding",
        "megafauna", "palaeogen", "histor", "decipher",
      ])
    ) {
      path = "/uploads/exam-covers/archaeology-history.svg";
    } else if (
      containsAny(hay, [
        "mycorrhiz", "forest", "tree-ring", "tree ring", "botan", "plant",
        "biodivers", "spice", "nutmeg", "coffee", "ecosystem",
      ])
    ) {
      path = "/uploads/exam-covers/ecology-forest.svg";
    } else if (
      containsAny(hay, [
        "permafrost", "aerosol", "climate", "geothermal", "terrace", "mining",
        "soil", "glacier", "ice age", "carbon", "oil", "energy", "cloud",
      ])
    ) {
      path = "/uploads/exam-covers/climate-earth.svg";
    } else if (
      containsAny(hay, [
        "avian", "dinosaur", "feather", "hymenoptera", "ant", "bee", "wasp",
        "island", "spider", "silk", "biomimicry", "sensory", "dolphin",
        "marine", "mammal", "whale", "crow", "termite", "wildlife", "animal",
      ])
    ) {
      path = "/uploads/exam-covers/wildlife-evolution.svg";
    } else if (
      containsAny(hay, [
        "optogenetic", "neural", "mind", "grid-cell", "grid cell", "brain",
        "sanitary", "germ", "disease", "medical", "cognitive", "bilingual",
        "health", "humour",
      ])
    ) {
      path = "/uploads/exam-covers/neuroscience-medicine.svg";
    } else if (
      containsAny(hay, [
        "radio-burst", "radio burst", "extragalactic", "quantum", "atomic",
        "clock", "photosynthesis", "solar", "space", "meteorite", "astronaut",
        "sunlight", "hydrothermal", "physics",
      ])
    ) {
      path = "/uploads/exam-covers/space-physics.svg";
    } else if (
      containsAny(hay, [
        "robot", "swarm", "autonomous", "driverless", "automation",
        "television", "radio", "tech", "digital", "algorithm", "consensus",
      ])
    ) {
      path = "/uploads/exam-covers/robotics-tech.svg";
    } else {
      path = "/uploads/exam-covers/society-language.svg";
    }
  }

  return resolveMediaUrl(path) ?? path;
}

export function detectSourceName(item: ClassifiableExam): string {
  const explicit = (item.sourceName ?? item.source ?? "").trim();
  if (explicit) return explicit;

  const hay = `${item.slug ?? ""} ${item.summary ?? ""} ${item.title ?? ""}`.toLowerCase();
  if (hay.includes("cambridge")) return "Cambridge IELTS";
  if (hay.includes("ielts-mentor") || hay.includes("ielts mentor")) return "IELTS Mentor";
  if (hay.includes("mini-ielts") || hay.includes("mini ielts")) return "Mini IELTS";
  if (hay.includes("actual")) return "Recent Actual Tests";
  return "Langfens Original";
}

export function normalizeSourceKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function matchesSourceFilter(sourceName: string, filter: string): boolean {
  if (!filter.trim()) return true;
  return (
    normalizeSourceKey(sourceName) === normalizeSourceKey(filter) ||
    sourceName.toLowerCase().includes(filter.trim().toLowerCase())
  );
}

export function detectTrack(item: ClassifiableExam): "ACADEMIC" | "GENERAL" | null {
  const explicit = String(item.track ?? "").trim().toUpperCase();
  if (explicit === "ACADEMIC" || explicit === "GENERAL") return explicit;

  const hay = `${item.level ?? ""} ${item.slug ?? ""} ${item.title ?? ""} ${item.summary ?? ""}`.toLowerCase();
  if (/\b(general|gt|letter)\b/.test(hay)) return "GENERAL";
  if (hay.includes("academic")) return "ACADEMIC";
  return null;
}

function stableHash(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (h * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export function classifyPracticeItem(
  item: ClassifiableExam,
  skill: SkillId
): PracticeClassification {
  const meta = SKILL_UNIT_META[skill];
  const hay = `${item.title ?? ""} ${item.slug ?? ""}`;
  const track = detectTrack(item);
  const sourceName = detectSourceName(item);
  const maxPart = skill === "listening" ? 4 : skill === "writing" ? 2 : 3;

  // 1. Determine whether this is a Full Mock Test vs Single Practice (API examMode takes precedence)
  const explicitMode = String(item.examMode ?? "").trim().toUpperCase();
  let isFullTest = false;
  if (explicitMode === "FULL") {
    isFullTest = true;
  } else if (explicitMode === "SINGLE") {
    isFullTest = false;
  } else if (skill === "reading") {
    isFullTest =
      (typeof item.passages === "number" && item.passages >= 3) ||
      (typeof item.sections === "number" && item.sections >= 3) ||
      (typeof item.totalQuestions === "number" && item.totalQuestions >= 30) ||
      FULL_TEST_RE.test(hay);
  } else if (skill === "listening") {
    isFullTest =
      (typeof item.sections === "number" && item.sections >= 4) ||
      (typeof item.totalQuestions === "number" && item.totalQuestions >= 30) ||
      FULL_TEST_RE.test(hay);
  } else {
    isFullTest = FULL_TEST_RE.test(hay);
  }

  // 2. Determine partNumber (API partNumber takes precedence)
  let partNumber: 1 | 2 | 3 | 4 | null = null;
  if (!isFullTest) {
    if (
      typeof item.partNumber === "number" &&
      item.partNumber >= 1 &&
      item.partNumber <= maxPart
    ) {
      partNumber = item.partNumber as 1 | 2 | 3 | 4;
    }

    if (partNumber === null && (skill === "writing" || skill === "speaking")) {
      const num = Number(item.examType);
      if (num >= 1 && num <= maxPart) {
        partNumber = num as 1 | 2 | 3;
      }
    }

    if (partNumber === null) {
      const match = hay.match(/(?:passage|section|part|task)\s*[-_#]?\s*([1-4])\b/i);
      if (match) {
        const parsed = Number(match[1]);
        if (parsed >= 1 && parsed <= maxPart) {
          partNumber = parsed as 1 | 2 | 3 | 4;
        }
      }
    }

    // Deterministic level/topic fallback for un-restarted local dev backends when partNumber is absent
    if (partNumber === null && (skill === "reading" || skill === "listening")) {
      const lvl = String(item.level ?? "").toUpperCase();
      if (lvl.includes("C1") || lvl.includes("C2")) {
        partNumber = skill === "listening" ? 4 : 3;
      } else if (lvl === "A1" || lvl === "A2" || lvl === "B1") {
        partNumber = 1;
      } else if (item.slug || item.title) {
        const bucket = (stableHash(`${item.slug ?? ""}:${item.title ?? ""}`) % maxPart) + 1;
        partNumber = bucket as 1 | 2 | 3 | 4;
      }
    }
  }

  // 3. Build vibrant WCAG AA (>= 4.5:1) color-coded ribbon pill
  const customLabel = String(item.unitLabel ?? "").trim();
  let unitBadge: UnitBadgeStyle;
  if (isFullTest) {
    const fullSections =
      skill === "reading" && typeof item.passages === "number" && item.passages >= 3
        ? `Full Test · ${item.passages} Passages`
        : skill === "listening" && typeof item.sections === "number" && item.sections >= 4
          ? `Full Test · ${item.sections} Sections`
          : customLabel || "Full Test";
    unitBadge = {
      label: fullSections,
      bgClass: "bg-[#15803D]",
      borderClass: "border-[#166534]",
    };
  } else if (partNumber === 1) {
    unitBadge = {
      label: customLabel || `${meta.unitLabel} 1`,
      bgClass: "bg-[#B45309]",
      borderClass: "border-[#92400E]",
    };
  } else if (partNumber === 2) {
    unitBadge = {
      label: customLabel || `${meta.unitLabel} 2`,
      bgClass: "bg-[#2563EB]",
      borderClass: "border-[#1D4ED8]",
    };
  } else if (partNumber === 3) {
    unitBadge = {
      label: customLabel || `${meta.unitLabel} 3`,
      bgClass: "bg-[#7C3AED]",
      borderClass: "border-[#6D28D9]",
    };
  } else if (partNumber === 4) {
    unitBadge = {
      label: customLabel || `${meta.unitLabel} 4`,
      bgClass: "bg-[#0F766E]",
      borderClass: "border-[#115E59]",
    };
  } else {
    unitBadge = {
      label: customLabel || meta.fallbackBadge,
      bgClass: "bg-[#0369A1]",
      borderClass: "border-[#075985]",
    };
  }

  return { isFullTest, partNumber, track, sourceName, unitBadge };
}

export function parsePracticeSearchParams(
  searchParams: { get(name: string): string | null },
  skill: SkillId
): PracticeFilterState {
  const rawMode = (searchParams.get("mode") ?? "").toLowerCase();
  const rawPart = (searchParams.get("part") ?? "").trim();
  const rawTrack = (searchParams.get("track") ?? "").toUpperCase();
  const rawSource = (searchParams.get("source") ?? "").trim();
  const rawTypes = (searchParams.get("types") ?? "").trim();
  const legacyItem = (searchParams.get("item") ?? "").toLowerCase();

  let mode: PracticeMode =
    rawMode === "single" || rawMode === "full" ? rawMode : "all";
  let part: PartFilter =
    rawPart === "1" || rawPart === "2" || rawPart === "3" || rawPart === "4"
      ? rawPart
      : "";

  // Backwards compatibility with legacy ?item=reading_full / writing_part1 / speaking_part2
  if (legacyItem && !rawMode && !rawPart) {
    const partMatch = legacyItem.match(/(?:part|task|passage|section)_?([1-4])/);
    if (partMatch) {
      mode = "single";
      part = partMatch[1] as PartFilter;
    } else if (legacyItem.includes("full")) {
      mode = "all";
    }
  }

  if (mode === "full") {
    part = "";
  }
  if (!SKILL_UNIT_META[skill].hasFullTests && mode === "full") {
    mode = "all";
  }

  const track: TrackFilter =
    rawTrack === "ACADEMIC" || rawTrack === "GENERAL" ? rawTrack : "";

  const types = rawTypes
    ? rawTypes
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

  return { mode, part, track, source: rawSource, types };
}

export function buildPracticeUrl(
  skill: SkillId,
  next: Partial<PracticeFilterState>
): string {
  const params = new URLSearchParams();
  if (next.mode && next.mode !== "all") params.set("mode", next.mode);
  if (next.part && next.mode !== "full") params.set("part", next.part);
  if (next.track) params.set("track", next.track);
  if (next.source) params.set("source", next.source);
  if (next.types && next.types.length > 0) {
    params.set("types", next.types.join(","));
  }
  const qs = params.toString();
  return qs ? `/practice/${skill}?${qs}` : `/practice/${skill}`;
}
