import { QUESTION_TYPE_LABELS, formatQuestionTypeLabel } from "@/components/practice/colors";

export const GRAMMAR_EXPLAIN_SEED_KEY = "langfens_grammar_explain_seed";

export const CEFR_LEVELS = ["ALL", "A1", "A2", "B1", "B2", "C1", "C2"] as const;
export type CefrLevelFilter = (typeof CEFR_LEVELS)[number];

export interface GrammarDrillItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  level?: string;
  durationMin?: number;
  totalQuestions?: number;
  tags: string[];
  createdAt?: string;
}

export interface GrammarCourseItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  level?: string;
  lessonCount: number;
}

export interface GrammarAttemptSummary {
  attemptId: string;
  examId: string;
  status: string;
  correctCount?: number;
  totalQuestions?: number;
}

export interface GrammarQuickCheck {
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface GrammarTopicGuide {
  id: string;
  level: Exclude<CefrLevelFilter, "ALL">;
  category: string;
  title: string;
  summary: string;
  formula: string;
  wrongExample: string;
  rightExample: string;
  whyItMatters: string;
  sampleCheckText: string;
  quickCheck: GrammarQuickCheck;
}

export function stripMarkdown(raw?: string | null): string {
  if (!raw) return "";
  return raw
    .replace(/\\n/g, " ")
    .replace(/[#>*_`~-]/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function unwrapArray(raw: unknown): Record<string, unknown>[] {
  if (Array.isArray(raw)) return raw as Record<string, unknown>[];
  if (!raw || typeof raw !== "object") return [];
  const obj = raw as Record<string, unknown>;
  const data = obj.data;
  if (Array.isArray(data)) return data as Record<string, unknown>[];
  if (data && typeof data === "object") {
    const inner = (data as Record<string, unknown>).data ?? (data as Record<string, unknown>).items;
    if (Array.isArray(inner)) return inner as Record<string, unknown>[];
    if (inner && typeof inner === "object" && Array.isArray((inner as Record<string, unknown>).items)) {
      return (inner as Record<string, unknown>).items as Record<string, unknown>[];
    }
  }
  if (Array.isArray(obj.items)) return obj.items as Record<string, unknown>[];
  return [];
}

export function normalizeGrammarExams(raw: unknown): GrammarDrillItem[] {
  const rows = unwrapArray(raw);
  const seen = new Set<string>();
  const items: GrammarDrillItem[] = [];

  for (const row of rows) {
    const id = typeof row.id === "string" ? row.id : "";
    if (!id || seen.has(id)) continue;
    const category = typeof row.category === "string" ? row.category.toUpperCase() : "";
    if (category && category !== "GRAMMAR") continue;
    seen.add(id);

    const rawTags = Array.isArray(row.tags)
      ? row.tags
          .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
          .map((t) => {
            const trimmed = t.trim();
            const upper = trimmed.toUpperCase();
            if (QUESTION_TYPE_LABELS[upper] || /^[A-Z0-9]+(?:_[A-Z0-9]+)+$/.test(trimmed)) {
              return formatQuestionTypeLabel(trimmed);
            }
            return trimmed;
          })
      : Array.isArray(row.questionTypes)
        ? row.questionTypes
            .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
            .map((t) => formatQuestionTypeLabel(t))
        : [];
    const tags = Array.from(new Set(rawTags));

    const description =
      stripMarkdown(
        (typeof row.descriptionMd === "string" && row.descriptionMd) ||
          (typeof row.summary === "string" && row.summary) ||
          (typeof row.description === "string" && row.description) ||
          ""
      ) || "Focused grammar drill with instant score review and AI rule breakdowns.";

    items.push({
      id,
      slug: typeof row.slug === "string" ? row.slug : id,
      title: typeof row.title === "string" && row.title.trim() ? row.title.trim() : "Grammar Practice",
      description,
      level: typeof row.level === "string" && row.level.trim() ? row.level.trim().toUpperCase() : undefined,
      durationMin: typeof row.durationMin === "number" && row.durationMin > 0 ? row.durationMin : undefined,
      totalQuestions:
        typeof row.totalQuestions === "number" && row.totalQuestions > 0
          ? row.totalQuestions
          : typeof row.questionCount === "number" && row.questionCount > 0
            ? row.questionCount
            : undefined,
      tags,
      createdAt: typeof row.createdAt === "string" ? row.createdAt : undefined,
    });
  }

  return items;
}

export function normalizeGrammarCourses(raw: unknown): GrammarCourseItem[] {
  const rows = unwrapArray(raw);
  const items: GrammarCourseItem[] = [];

  for (const row of rows) {
    const id = typeof row.id === "string" ? row.id : "";
    const slug = typeof row.slug === "string" ? row.slug : id;
    if (!id || !slug) continue;
    const lessons = Array.isArray(row.lessons) ? row.lessons : [];
    items.push({
      id,
      slug,
      title: typeof row.title === "string" && row.title.trim() ? row.title.trim() : "Grammar Course",
      description:
        stripMarkdown(
          (typeof row.descriptionMd === "string" && row.descriptionMd) ||
            (typeof row.description === "string" && row.description) ||
            ""
        ) || "Structured grammar lessons with practice quizzes.",
      level: typeof row.level === "string" && row.level.trim() ? row.level.trim().toUpperCase() : undefined,
      lessonCount:
        typeof row.lessonCount === "number" && row.lessonCount >= 0 ? row.lessonCount : lessons.length,
    });
  }

  return items;
}

export function mapAttemptsByExamId(
  raw: unknown
): Record<string, { latestCompleted?: GrammarAttemptSummary; inProgress?: GrammarAttemptSummary }> {
  const rows = unwrapArray(raw);
  const map: Record<string, { latestCompleted?: GrammarAttemptSummary; inProgress?: GrammarAttemptSummary }> = {};

  for (const row of rows) {
    const attemptId =
      (typeof row.id === "string" && row.id) ||
      (typeof row.attemptId === "string" && row.attemptId) ||
      "";
    const examId =
      (typeof row.examId === "string" && row.examId) ||
      (row.paper && typeof row.paper === "object" && typeof (row.paper as Record<string, unknown>).id === "string"
        ? ((row.paper as Record<string, unknown>).id as string)
        : "");
    if (!attemptId || !examId) continue;

    const status = typeof row.status === "string" ? row.status.toUpperCase() : "";
    const summary: GrammarAttemptSummary = {
      attemptId,
      examId,
      status,
      correctCount: typeof row.correctCount === "number" ? row.correctCount : undefined,
      totalQuestions:
        typeof row.totalQuestions === "number"
          ? row.totalQuestions
          : typeof row.totalQuestion === "number"
            ? row.totalQuestion
            : undefined,
    };

    if (!map[examId]) map[examId] = {};
    if (status === "SUBMITTED" || status === "COMPLETED" || status === "GRADED") {
      if (!map[examId].latestCompleted) map[examId].latestCompleted = summary;
    } else if (status === "STARTED" || status === "IN_PROGRESS") {
      if (!map[examId].inProgress) map[examId].inProgress = summary;
    }
  }

  return map;
}

export function computeGrammarProgress(
  drills: GrammarDrillItem[],
  attemptsByExam: Record<string, { latestCompleted?: GrammarAttemptSummary; inProgress?: GrammarAttemptSummary }>
): {
  completedDrills: number;
  avgAccuracyPct: number | null;
  resumeDrill: { drill: GrammarDrillItem; attemptId: string } | null;
} {
  let completedDrills = 0;
  let totalCorrect = 0;
  let totalQs = 0;
  let resumeDrill: { drill: GrammarDrillItem; attemptId: string } | null = null;

  for (const drill of drills) {
    const entry = attemptsByExam[drill.id];
    if (!resumeDrill && entry?.inProgress?.attemptId) {
      resumeDrill = { drill, attemptId: entry.inProgress.attemptId };
    }
    if (entry?.latestCompleted) {
      completedDrills++;
      if (
        typeof entry.latestCompleted.correctCount === "number" &&
        typeof entry.latestCompleted.totalQuestions === "number" &&
        entry.latestCompleted.totalQuestions > 0
      ) {
        totalCorrect += entry.latestCompleted.correctCount;
        totalQs += entry.latestCompleted.totalQuestions;
      }
    }
  }

  return {
    completedDrills,
    avgAccuracyPct: totalQs > 0 ? Math.round((totalCorrect / totalQs) * 100) : null,
    resumeDrill,
  };
}

export const GRAMMAR_TOPICS: GrammarTopicGuide[] = [
  {
    id: "present-perfect-vs-past",
    level: "B1",
    category: "Tense",
    title: "Present perfect vs. past simple",
    summary:
      "Use past simple for finished events anchored to a specific time; use present perfect for changes continuing into the present.",
    formula: "Past simple: S + V2/ed (with past time)  |  Present perfect: S + have/has + V3 (until now)",
    wrongExample: "Since 2015, the number of commuters using electric buses increased sharply.",
    rightExample: "Since 2015, the number of commuters using electric buses has increased sharply.",
    whyItMatters: "Essential in IELTS Writing Task 1 trend descriptions and Speaking Part 1 experience answers.",
    sampleCheckText:
      "Since 2015, the number of commuters using electric buses increased sharply, and last year the city has opened two new lines.",
    quickCheck: {
      prompt: "Since 2018, average solar battery prices ____ by more than half.",
      options: ["dropped", "have dropped", "were dropping"],
      correctIndex: 1,
      explanation: "'Since 2018' connects a past starting point to the present, requiring present perfect ('have dropped').",
    },
  },
  {
    id: "subject-verb-agreement",
    level: "B1",
    category: "Subject-verb",
    title: "Subject-verb agreement with complex noun phrases",
    summary:
      "Identify the head noun before prepositional modifiers ('of', 'in', 'with') so singular subjects keep singular verbs.",
    formula: "Head noun (singular) + [prepositional phrase] + singular verb (+ s/es)",
    wrongExample: "The proportion of university students studying abroad have risen steadily.",
    rightExample: "The proportion of university students studying abroad has risen steadily.",
    whyItMatters: "Long academic noun phrases are the most frequent trap for Grammatical Range and Accuracy.",
    sampleCheckText:
      "The proportion of university students studying abroad have risen steadily, while a wide range of scholarships are available.",
    quickCheck: {
      prompt: "The percentage of urban households owning bicycles ____ risen in recent years.",
      options: ["have", "has", "are"],
      correctIndex: 1,
      explanation: "The head noun is singular ('percentage'), not 'households' or 'bicycles', so use 'has'.",
    },
  },
  {
    id: "articles-and-countability",
    level: "B1",
    category: "Article",
    title: "Articles and uncountable nouns in general claims",
    summary:
      "Do not pair 'a/an' or plural '-s' with uncountable nouns like advice, information, equipment, research, or pollution.",
    formula: "General plural/uncountable: zero article  |  Specific noun: the + noun  |  Single countable: a/an + noun",
    wrongExample: "Governments should provide an useful information about public transport.",
    rightExample: "Governments should provide useful information about public transport.",
    whyItMatters: "Article and countability slips lower Band 6 essays into Band 5.5 accuracy.",
    sampleCheckText:
      "Governments should provide an useful information about the pollution so that citizen can make better choice.",
    quickCheck: {
      prompt: "The clinic invested heavily in ____ to speed up diagnostics.",
      options: ["a modern equipment", "modern equipments", "modern equipment"],
      correctIndex: 2,
      explanation: "'Equipment' is uncountable in English, so it takes neither 'a' nor a plural '-s'.",
    },
  },
  {
    id: "comparatives-and-data",
    level: "A2",
    category: "Comparison",
    title: "Comparative modifiers and Task 1 proportions",
    summary:
      "Pair single-syllable adjectives with '-er' and multi-syllable adjectives with 'more', never both; use 'than' after comparatives.",
    formula: "much / far / slightly + comparative + than  |  twice as + adj + as",
    wrongExample: "Rail travel was more faster and cheaper as flying for short domestic trips.",
    rightExample: "Rail travel was much faster and cheaper than flying for short domestic trips.",
    whyItMatters: "Accurate comparisons are the backbone of IELTS Academic Writing Task 1 charts and tables.",
    sampleCheckText:
      "Rail travel was more faster as driving, while bus fares remained the most cheapest option.",
    quickCheck: {
      prompt: "In 2022, wind power output was ____ than coal generation in the region.",
      options: ["more higher", "significantly higher", "highest"],
      correctIndex: 1,
      explanation: "Never combine 'more' with '-er'; modify 'higher' with an adverb like 'significantly'.",
    },
  },
  {
    id: "gerunds-vs-infinitives",
    level: "B1",
    category: "Verb pattern",
    title: "Gerunds (-ing) vs. infinitives (to + V)",
    summary:
      "Use V-ing after prepositions and verbs like enjoy, avoid, consider, suggest; use to + V after decide, aim, afford, encourage + obj.",
    formula: "Preposition / avoid / suggest + V-ing  |  aim / afford / enable + O + to + V",
    wrongExample: "Cities can reduce emissions by encourage commuters using shared shuttles.",
    rightExample: "Cities can reduce emissions by encouraging commuters to use shared shuttles.",
    whyItMatters: "Clean verb patterns prevent awkward phrasing across Speaking Part 3 and Writing Task 2.",
    sampleCheckText:
      "Authorities should avoid to build wider highways and focus on encourage residents cycling.",
    quickCheck: {
      prompt: "The study recommends ____ strict noise limits near coastal breeding zones.",
      options: ["to introduce", "introducing", "introduce"],
      correctIndex: 1,
      explanation: "'Recommend' takes a gerund ('introducing') directly when no subject clause follows.",
    },
  },
  {
    id: "relative-clauses",
    level: "B2",
    category: "Structure",
    title: "Defining vs. non-defining relative clauses",
    summary:
      "Use commas and 'which/who' (never 'that') for extra non-defining information; omit commas when narrowing down which noun you mean.",
    formula: "Defining: N + that/which + clause  |  Non-defining: N, which/who + clause,",
    wrongExample: "Renewable energy, that is becoming cheaper every year, still requires grid storage.",
    rightExample: "Renewable energy, which is becoming cheaper every year, still requires grid storage.",
    whyItMatters: "Complex relative sentences boost Grammatical Range cleanly when punctuated properly.",
    sampleCheckText:
      "Renewable energy, that is becoming cheaper every year, still requires grid storage which engineers are designing now.",
    quickCheck: {
      prompt: "The coastal wetland, ____ supports migratory birds, is now a protected reserve.",
      options: ["that", "which", "what"],
      correctIndex: 1,
      explanation: "Non-defining relative clauses (set off by commas) must use 'which', never 'that'.",
    },
  },
  {
    id: "conditionals-and-hedging",
    level: "B2",
    category: "Modals",
    title: "Conditionals and hedging modals in arguments",
    summary:
      "Keep hypothetical clauses parallel ('If + past simple, ... would + V') and soften absolute claims with modals like may, might, or could.",
    formula: "Second conditional: If + S + V2/were, S + would/could + V",
    wrongExample: "If municipalities invest more in cycling lanes, commuters would abandon cars tomorrow.",
    rightExample: "If municipalities invested more in cycling lanes, more commuters might choose bicycles.",
    whyItMatters: "Balanced hedging and accurate conditionals signal Band 7+ Writing Task 2 control.",
    sampleCheckText:
      "If municipalities invest more in cycling lanes, commuters would abandon private cars immediately.",
    quickCheck: {
      prompt: "If local councils ____ dedicated bike lanes, road congestion would drop noticeably.",
      options: ["built", "build", "will build"],
      correctIndex: 0,
      explanation: "A second conditional pairs 'If + past simple (built)' with 'would + base verb'.",
    },
  },
  {
    id: "passive-voice-process",
    level: "B2",
    category: "Passive",
    title: "Passive voice in process & data reports",
    summary:
      "Focus on the material or stage instead of an unnamed worker by keeping 'be + past participle (V3)' accurate across tenses.",
    formula: "Process step: Object + is/are + V3  |  Future projection: Object + is expected to be + V3",
    wrongExample: "Once the beans are collect, they roast at high temperatures before packaging.",
    rightExample: "Once the beans are collected, they are roasted at high temperatures before packaging.",
    whyItMatters: "Task 1 diagrams and formal academic explanations rely heavily on clean passive forms.",
    sampleCheckText:
      "Once the coffee beans are collect, they roast in large drums and then the moisture was removed.",
    quickCheck: {
      prompt: "After the glass bottles are sorted by colour, they ____ into tiny fragments.",
      options: ["crush", "are crushed", "crushing"],
      correctIndex: 1,
      explanation: "Bottles receive the action, so present simple passive ('are crushed') is required.",
    },
  },
  {
    id: "prepositions-and-collocations",
    level: "B2",
    category: "Preposition",
    title: "Dependent prepositions & academic collocations",
    summary:
      "Pair high-frequency academic verbs and nouns with their fixed prepositions (impact on, result in, depend on, suffer from).",
    formula: "Verb/Noun + fixed preposition + Noun/V-ing (e.g. 'lead to', 'benefit from', 'effect on')",
    wrongExample: "Rising housing costs have a negative effect to young families in major cities.",
    rightExample: "Rising housing costs have a negative effect on young families in major cities.",
    whyItMatters: "Preposition precision directly separates Band 6.5 from Band 7.5+ natural phrasing.",
    sampleCheckText:
      "Rising housing costs have a negative effect to young families who depend of affordable rentals.",
    quickCheck: {
      prompt: "Prolonged sleep deprivation can result ____ impaired memory consolidation.",
      options: ["to", "in", "from"],
      correctIndex: 1,
      explanation: "'Result in' introduces an effect/outcome; 'result from' introduces a cause.",
    },
  },
  {
    id: "concession-and-linkers",
    level: "B2",
    category: "Cohesion",
    title: "Concession clauses: although vs. despite",
    summary:
      "Follow 'although / even though / whereas' with a full clause (S + V), and follow 'despite / in spite of' with a noun phrase or V-ing.",
    formula: "Although + S + V, main clause  |  Despite + Noun / V-ing, main clause",
    wrongExample: "Despite the tuition fees rose sharply, international enrolment continued to grow.",
    rightExample: "Although tuition fees rose sharply, international enrolment continued to grow.",
    whyItMatters: "Eliminates the #1 subordinating conjunction mistake in Band 6–7 argumentative essays.",
    sampleCheckText:
      "Despite the weather was severe, researchers completed the survey; although the high cost, they published open data.",
    quickCheck: {
      prompt: "____ facing tight budget constraints, the museum expanded its free weekend programmes.",
      options: ["Although", "Despite", "However"],
      correctIndex: 1,
      explanation: "'Facing tight budget constraints' is a gerund phrase (not a full clause), so 'Despite' fits.",
    },
  },
  {
    id: "inversion-and-participles",
    level: "C1",
    category: "Word order",
    title: "Negative inversion & participle clauses",
    summary:
      "When placing negative adverbials like 'Not only' or 'Seldom' first for emphasis, invert the auxiliary before the subject.",
    formula: "Not only + auxiliary + S + V, but S + also + V  |  V-ing / V3 + clause (same subject)",
    wrongExample: "Not only green spaces cool down dense neighborhoods, they also reduce stress.",
    rightExample: "Not only do green spaces cool down dense neighborhoods, but they also reduce stress.",
    whyItMatters: "Controlled inversion and participle clauses demonstrate effortless Band 8 grammatical variety.",
    sampleCheckText:
      "Not only green spaces cool down dense neighborhoods, but also encouraging residents spending more time outdoors.",
    quickCheck: {
      prompt: "Seldom ____ such rapid shifts in urban commuting habits within a single decade.",
      options: ["planners have witnessed", "have planners witnessed", "planners witnessed"],
      correctIndex: 1,
      explanation: "Starting a sentence with negative adverb 'Seldom' requires auxiliary-subject inversion ('have planners').",
    },
  },
  {
    id: "cleft-and-nominalisation",
    level: "C1",
    category: "Emphasis",
    title: "Cleft sentences & academic nominalisation",
    summary:
      "Use 'It is X that...' or 'What matters most is...' to spotlight a key argument, and turn wordy clauses into concise noun phrases.",
    formula: "It is + [focus] + that/who + clause  |  What + S + V + is + [focus]",
    wrongExample: "It is lack of funding what slows down coastal restoration projects.",
    rightExample: "It is a lack of sustained funding that slows down coastal restoration projects.",
    whyItMatters: "Lifts essay register and clarity for Band 8+ Academic Writing Task 2.",
    sampleCheckText:
      "It is poor urban planning what causes severe flooding, and what residents need are cleaner air.",
    quickCheck: {
      prompt: "It was the discovery of bilingual inscriptions ____ enabled scholars to decipher the script.",
      options: ["what", "that", "which it"],
      correctIndex: 1,
      explanation: "An 'It-cleft' uses 'that' (or 'who' for people) to connect the focused element to the clause.",
    },
  },
];

export const GRAMMAR_CATEGORIES: string[] = [
  "ALL",
  ...Array.from(new Set(GRAMMAR_TOPICS.map((t) => t.category))),
];
