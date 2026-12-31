// @vitest-environment happy-dom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getWrongAnswers: vi.fn(),
  getQuestionTypes: vi.fn(),
  getAchievements: vi.fn(),
  getGamificationStats: vi.fn(),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

const routerPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: routerPush, replace: vi.fn() }),
}));

vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useReducedMotion: () => false,
  motion: new Proxy(
    {},
    {
      get: (_t, tag: string) =>
        ({ children, initial: _i, animate: _a, exit: _e, transition: _tr, ...rest }: any) =>
          React.createElement(tag, rest, children),
    }
  ),
}));

vi.mock("@/components/PenguinLottie", () => ({
  default: () => <div data-testid="penguin" />,
}));

vi.mock("@/services/analytics", () => ({
  getWrongAnswers: mocks.getWrongAnswers,
}));

vi.mock("@/services/exams", () => ({
  getQuestionTypes: mocks.getQuestionTypes,
}));

vi.mock("@/services/gamification", () => ({
  getAchievements: mocks.getAchievements,
  getGamificationStats: mocks.getGamificationStats,
}));

import {
  formatProvenance,
  formatQuestionType,
  isoToLocalDateKey,
  parseActivity,
  parseAiInsights,
  parseStrengths,
  parseSummary,
  toLocalDateKey,
} from "../_lib/utils";
import { AiCoachBanner } from "../_components/AiCoachBanner";
import { KpiStrip } from "../_components/KpiStrip";
import { QuestionTypeBars } from "../_components/QuestionTypeBars";
import { StrengthsFocus } from "../_components/StrengthsFocus";
import { SkillBandCard } from "../_components/SkillBandCard";
import { TwoColPerformance } from "../_components/TwoColPerformance";
import {
  formatCorrectAnswer,
  formatPromptPreview,
  formatUserAnswer,
} from "../../error-review/utils";
import { CANONICAL_QUESTION_TYPES } from "../../error-review/constants";
import ErrorReviewPage from "../../error-review/page";
import { parseReading } from "../../history/_lib/parsers";
import { relativeAttemptTime, ts } from "../../history/_lib/filters";
import { AttemptCard } from "../../history/_components/AttemptCard";
import { normalizeAttemptItem } from "../../home/components/utils";
import { buildAttemptUrl } from "../../home/attemptNavigation";
import { RecentActivityTimeline } from "../../home/components/RecentActivityTimeline";
import { StreakCalendar } from "../../home/components/StreakCalendar";
import { LeaderboardRow } from "../../leaderboard/components/LeaderboardRow";
import AchievementsPage from "../../achievements/page";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let container: HTMLDivElement;

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

async function renderEl(el: React.ReactNode) {
  await act(async () => {
    root.render(el);
    await tick(25);
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
  vi.useRealTimers();
});

describe("Progress Hub P0/P1 Regressions", () => {
  it("Analytics: KpiStrip uses backend averageBand and clarifies bestBand as highest single test", async () => {
    const summary = parseSummary({
      data: {
        data: {
          totalAttempts: 4,
          totalStudyTimeMin: 90,
          avgScore: 68,
          currentStreak: 2,
          testsBySkill: { READING: 3, PLACEMENT: 1 },
          bestBand: 9.0,
          averageBand: 5.0,
          bestBandSkill: "READING",
        },
      },
    });
    expect(summary.bestBand).toBe(9.0);
    expect(summary.averageBand).toBe(5.0);
    expect(summary.bestBandSkill).toBe("READING");

    await renderEl(
      <KpiStrip
        summary={summary}
        trend={[{ skill: "overall", points: [{ date: "2026-12-05", avgScore: 68, testCount: 4 }] }]}
      />
    );
    expect(container.textContent).toContain("5.0");
    expect(container.textContent).toContain("9.0");
    expect(container.textContent).toContain("Best test band");
    expect(container.textContent).toContain("Highest single test · Reading");
    expect(container.textContent).toContain("3 skill tests · 1 placement");
  });

  it("Analytics: AiCoachBanner renders ALL returned focusAreas and recommendations", async () => {
    const insights = parseAiInsights({
      data: {
        data: {
          summary: "You are currently performing at Band 6.5 overall.",
          trendAnalysis: "Your Listening accuracy improved this week.",
          focusAreas: [
            { skill: "READING", area: "Matching Features", reason: "Practice scanning names", priority: 1 },
            { skill: "LISTENING", area: "Map Labelling", reason: "Track directional verbs", priority: 2 },
            { skill: "WRITING", area: "Task Response", reason: "Develop both views fully", priority: 3 },
          ],
          recommendations: [
            "Complete 2 timed Matching Features sets.",
            "Shadow 10 minutes of campus dialogues daily.",
            "Outline Task 2 body paragraphs before writing.",
          ],
        },
      },
    });

    await renderEl(<AiCoachBanner recommendations={[]} insights={insights} />);
    const text = container.textContent ?? "";
    expect(text).toContain("Matching Features");
    expect(text).toContain("Map Labelling");
    expect(text).toContain("Task Response");
    expect(text).toContain("Complete 2 timed Matching Features sets.");
    expect(text).toContain("Shadow 10 minutes of campus dialogues daily.");
    expect(text).toContain("Outline Task 2 body paragraphs before writing.");
  });

  it("Analytics: humanizes provenance labels and strips redundant skill prefixes", async () => {
    expect(formatProvenance("objective_grader:attempt-service.objective-grader")).toBe("Auto-graded");
    expect(formatProvenance("llm_rubric:gpt-4o")).toBe("AI Rubric");
    expect(formatProvenance("p2b_e2e_u16")).toBe("Acoustic Analysis");
    expect(formatProvenance("p2b_prod_conformer")).toBe("Acoustic Analysis");
    expect(formatProvenance("asr_text_alignment")).toBe("Speech Alignment");
    expect(formatQuestionType("LISTENING: exam.listening")).toBe("Listening");
    expect(formatQuestionType("WRITING: skill.writing")).toBe("Writing");
    expect(formatQuestionType("Listening: Listening")).toBe("Listening");
    expect(formatQuestionType("WRITING: gram.tense")).toBe("Writing: Tense");

    await renderEl(
      <SkillBandCard
        skill="READING"
        band={7.0}
        accuracy={null}
        testCount={3}
        provenance="objective_grader:attempt-service.objective-grader"
      />
    );
    expect(container.textContent).toContain("Source: Auto-graded");
    expect(container.textContent).not.toContain("attempt-service");
  });

  it("Error Review: unwraps JSON answers, removes bogus Paragraph prefix, cleans markdown tables, and filters all 19 types + clickable pills", async () => {
    expect(formatUserAnswer('{"1":"erosion"}')).toBe("erosion");
    expect(formatUserAnswer('{"2":"wind","1":"solar"}')).toBe("1: solar; 2: wind");
    expect(formatUserAnswer('["step-a","step-b"]')).toBe("step-a → step-b");
    expect(formatUserAnswer('{"1":""}')).toBe("Not answered");

    expect(formatCorrectAnswer("A", "MATCHING_FEATURES")).toBe("A");
    expect(formatCorrectAnswer("B", "MATCHING_ENDINGS")).toBe("B");
    expect(formatCorrectAnswer("C", "CLASSIFICATION")).toBe("C");
    expect(formatCorrectAnswer("A. Dr. Vance", "MATCHING_FEATURES")).toBe("A. Dr. Vance");

    expect(
      formatPromptPreview("Complete the table:\n| Year | Event |\n| --- | --- |\n| 1995 | Opening |")
    ).toBe("Complete the table: Year · Event 1995 · Opening");

    mocks.getQuestionTypes.mockResolvedValue({ data: { data: ["MULTIPLE_CHOICE_SINGLE"] } });
    mocks.getWrongAnswers.mockResolvedValue({
      data: {
        data: {
          items: [
            {
              answerId: "a1",
              questionId: "q1",
              questionContent: "| Col A | Col B |\n| --- | --- |\n| 1 | 2 |",
              questionType: "TABLE_COMPLETION",
              skill: "LISTENING",
              sectionTitle: "Part 1",
              userAnswer: '{"1":"wrong"}',
              correctAnswer: "right",
              attemptDate: "2026-12-05T10:00:00Z",
              examId: "e1",
              attemptId: "at1",
            },
          ],
          total: 1,
          page: 1,
          pageSize: 20,
          statsByType: { TABLE_COMPLETION: 1, MATCHING_FEATURES: 2 },
        },
      },
    });

    await renderEl(<ErrorReviewPage />);
    const typeSelect = container.querySelector<HTMLSelectElement>('select[aria-label="Filter by question type"]')!;
    const optionValues = Array.from(typeSelect.options).map((o) => o.value).filter(Boolean);
    expect(optionValues.length).toBeGreaterThanOrEqual(CANONICAL_QUESTION_TYPES.length);
    expect(optionValues).toContain("MATCHING_ENDINGS");
    expect(optionValues).toContain("FLOW_CHART");
    expect(container.textContent).not.toContain("| --- |");
    expect(container.textContent).not.toContain('{"1":');

    const pillBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Matching Features")
    )!;
    expect(pillBtn).toBeTruthy();
    await act(async () => {
      pillBtn.click();
      await tick(25);
    });
    expect(mocks.getWrongAnswers).toHaveBeenLastCalledWith(
      expect.objectContaining({ questionType: "MATCHING_FEATURES" })
    );
  });

  it("History: reads item.skill for Listening, uses startedAt fallback, and never labels yesterday as today", () => {
    const parsed = parseReading({
      data: {
        data: [
          {
            attemptId: "att-listen",
            examId: "ex-1",
            title: "University Library Orientation",
            skill: "LISTENING",
            status: "GRADED",
            startedAt: "2026-12-05T08:00:00Z",
            submittedAt: "2026-12-05T08:30:00Z",
            scorePct: 80,
          },
          {
            attemptId: "att-inprog",
            examId: "ex-2",
            title: "Academic Passage 1",
            skill: "READING",
            status: "IN_PROGRESS",
            startedAt: "2026-12-05T20:00:00Z",
            submittedAt: null,
          },
        ],
      },
    });

    expect(parsed[0].skill).toBe("listening");
    expect(parsed[0].bandScore).toBe(7.5);
    expect(ts(parsed[1])).toBeGreaterThan(ts(parsed[0]));

    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 6, 0, 30, 0)); // Dec 6 00:30 local
    const yesterdayLate = new Date(2026, 11, 5, 23, 0, 0).toISOString(); // Dec 5 23:00 local (1.5h ago, yesterday!)
    expect(relativeAttemptTime(yesterdayLate)).toBe("yesterday");
  });

  it("Achievements: renders progress bars on locked badges and sorts unlocked first", async () => {
    mocks.getAchievements.mockResolvedValue({
      data: {
        data: [
          {
            id: "locked-low",
            slug: "test-10",
            title: "Test Veteran",
            description: "Complete 10 tests",
            category: "TEST",
            tier: "RARE",
            requiredValue: 10,
            xpReward: 200,
            isUnlocked: false,
          },
          {
            id: "locked-close",
            slug: "test-4",
            title: "Rising Scholar",
            description: "Complete 4 tests",
            category: "TEST",
            tier: "COMMON",
            requiredValue: 4,
            xpReward: 100,
            isUnlocked: false,
          },
          {
            id: "unlocked-1",
            slug: "test-1",
            title: "First Steps",
            description: "Complete 1 test",
            category: "TEST",
            tier: "COMMON",
            requiredValue: 1,
            xpReward: 50,
            isUnlocked: true,
            unlockedAt: "2026-12-05T10:00:00Z",
          },
        ],
      },
    });
    mocks.getGamificationStats.mockResolvedValue({
      data: {
        data: {
          currentStreak: 2,
          totalTestsCompleted: 3,
          totalCardsReviewed: 10,
          totalLessonsCompleted: 1,
        },
      },
    });

    await renderEl(<AchievementsPage />);

    const headings = Array.from(container.querySelectorAll("h3")).map((h) => h.textContent);
    // Unlocked first, then closest-to-unlock (3/4 = 75%), then further locked (3/10 = 30%)
    expect(headings).toEqual(["First Steps", "Rising Scholar", "Test Veteran"]);

    const progressBars = container.querySelectorAll('[role="progressbar"]');
    expect(progressBars.length).toBe(2);
    expect(container.textContent).toContain("3/4");
    expect(container.textContent).toContain("75%");
    expect(container.textContent).toContain("3/10");
    expect(container.textContent).toContain("30%");
  });

  it("Home & History: classifies Placement distinctly, uses placementBand/placementLevel (even 0), and routes to /placement", async () => {
    // Home utils + navigation
    const homeInProg = normalizeAttemptItem({
      attemptId: "pl-1",
      examId: "ex-pl",
      title: "English Placement Test",
      skill: "PLACEMENT",
      status: "IN_PROGRESS",
    });
    expect(homeInProg.skill).toBe("Placement");
    expect(buildAttemptUrl({ ...homeInProg, status: "IN_PROGRESS" })).toBe("/placement/pl-1");

    const homeGraded = normalizeAttemptItem({
      attemptId: "pl-2",
      examId: "ex-pl",
      title: "English Placement Test",
      skill: "PLACEMENT",
      status: "GRADED",
      scorePct: 8,
      placementBand: 1.5,
      placementLevel: "A1",
    });
    expect(homeGraded.skill).toBe("Placement");
    expect(homeGraded.band).toBe(1.5);
    expect(homeGraded.scoreUnit).toBe("band");
    expect(buildAttemptUrl({ ...homeGraded, status: "GRADED" })).toBe("/placement/pl-2/result");

    // History parsers: authoritative placementBand (1.5 & 0) + placementLevel A1
    const parsed = parseReading({
      data: {
        data: [
          {
            attemptId: "pl-graded",
            examId: "ex-pl",
            title: "English Placement Test",
            skill: "PLACEMENT",
            status: "GRADED",
            scorePct: 8, // Reading curve would say 2.0 / A2!
            placementBand: 1.5,
            placementLevel: "A1",
            submittedAt: "2026-12-05T10:00:00Z",
          },
          {
            attemptId: "pl-zero",
            examId: "ex-pl",
            title: "English Placement Test",
            skill: "PLACEMENT",
            status: "GRADED",
            scorePct: 5,
            placementBand: 0,
            placementLevel: "A1",
            submittedAt: "2026-12-04T10:00:00Z",
          },
          {
            attemptId: "pl-ip",
            examId: "ex-pl",
            title: "English Placement Test",
            skill: "PLACEMENT",
            status: "IN_PROGRESS",
            startedAt: "2026-12-06T01:00:00Z",
          },
        ],
      },
    });

    expect(parsed[0].skill).toBe("placement");
    expect(parsed[0].bandScore).toBe(1.5);
    expect(parsed[0].placementLevel).toBe("A1");
    expect(parsed[1].skill).toBe("placement");
    expect(parsed[1].bandScore).toBe(0);
    expect(parsed[2].skill).toBe("placement");
    expect(parsed[2].bandScore).toBeNull();

    // AttemptCard renders Placement badge, 1.5, CEFR A1, and routes to /placement/{id}/result or /placement/{id}
    await renderEl(<AttemptCard attempt={parsed[0]} source={parsed[0].skill} index={0} />);
    expect(container.textContent).toContain("Placement");
    expect(container.textContent).toContain("1.5");
    expect(container.textContent).toContain("CEFR A1");
    expect(container.textContent).not.toContain("CEFR A2");
    await act(async () => {
      container.querySelector("button")!.click();
    });
    expect(routerPush).toHaveBeenLastCalledWith("/placement/pl-graded/result");

    await renderEl(<AttemptCard attempt={parsed[2]} source={parsed[2].skill} index={0} />);
    await act(async () => {
      container.querySelector("button")!.click();
    });
    expect(routerPush).toHaveBeenLastCalledWith("/placement/pl-ip");
  });

  it("Analytics: QuestionTypeBars filters by item.skill and maps Pronunciation to Speaking tab", async () => {
    const parsed = parseStrengths({
      data: {
        data: {
          strengths: [
            { type: "Multiple Choice", accuracy: 90, totalQuestions: 10, correctAnswers: 9, skill: "READING" },
            { type: "Pronunciation: Read Aloud", accuracy: 88, totalQuestions: 4, correctAnswers: 4, skill: "SPEAKING" },
          ],
          weaknesses: [
            { type: "Multiple Choice", accuracy: 40, totalQuestions: 5, correctAnswers: 2, skill: "LISTENING" },
            { type: "Writing: Task Response", accuracy: 45, totalQuestions: 3, correctAnswers: 1, skill: "WRITING" },
          ],
        },
      },
    });

    const items = [...parsed.strengths, ...parsed.weaknesses];
    await renderEl(<QuestionTypeBars items={items} />);
    // On ALL tab, duplicate Multiple Choice labels are disambiguated by skill
    expect(container.textContent).toContain("Reading · Multiple Choice");
    expect(container.textContent).toContain("Listening · Multiple Choice");

    const clickTab = async (label: string) => {
      const btn = Array.from(container.querySelectorAll("button")).find((b) => b.textContent === label)!;
      await act(async () => {
        btn.click();
        await tick(10);
      });
    };

    await clickTab("Speaking");
    expect(container.textContent).toContain("Pronunciation: Read Aloud");
    expect(container.textContent).not.toContain("Multiple Choice");

    await clickTab("Listening");
    expect(container.textContent).toContain("Multiple Choice");
    expect(container.textContent).toContain("40%");
    expect(container.textContent).not.toContain("90%");
  });

  it("Diagnostic mastery uses observations instead of synthetic correct-answer counts", async () => {
    const parsed = parseStrengths({ data: { data: { strengths: [
      { type: "Pronunciation: Read Aloud", accuracy: 75, totalQuestions: null, correctAnswers: null,
        skill: "SPEAKING", measurementKind: "diagnostic_mastery", sampleCount: 1 },
      { type: "Multiple Choice", accuracy: 90, totalQuestions: 10, correctAnswers: 9, skill: "READING",
        measurementKind: "objective_accuracy" }
    ], weaknesses: [] } } });
    expect(parsed.strengths[0].correctAnswers).toBeNull();
    await renderEl(<StrengthsFocus {...parsed} />);
    const pills = [...container.querySelectorAll("button")];
    await act(async () => pills[0].click());
    expect(container.textContent).toContain("75% diagnostic mastery");
    expect(container.textContent).toContain("1 diagnostic observation (not question answers)");
    expect(container.textContent).not.toContain("1/1 correct");
    await act(async () => pills[1].click());
    expect(container.textContent).toContain("90% accuracy");
    expect(container.textContent).toContain("9/10 correct");
    await renderEl(<QuestionTypeBars items={parsed.strengths} />);
    expect(container.textContent).toContain("Pronunciation: Read Aloud (mastery)");
    expect(container.querySelector('[aria-label="Pronunciation: Read Aloud: diagnostic mastery"]')).not.toBeNull();
  });

  it("Timezone: Activity heatmap & StreakCalendar bucket ISO timestamps by local calendar date", async () => {
    const now = new Date();
    // 00:30 local time (in UTC+7 this is 17:30 UTC of the PREVIOUS UTC day!)
    const earlyLocalToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 30, 0);
    const expectedLocalKey = toLocalDateKey(earlyLocalToday);
    expect(isoToLocalDateKey(earlyLocalToday.toISOString())).toBe(expectedLocalKey);
    expect(isoToLocalDateKey("2026-12-05")).toBe("2026-12-05");

    const parsed = parseActivity({
      data: {
        data: {
          activities: [
            { date: earlyLocalToday.toISOString() },
            { date: earlyLocalToday.toISOString() },
          ],
        },
      },
    });
    const todayEntry = parsed.find((d) => d.date === expectedLocalKey);
    expect(todayEntry?.count).toBe(2);

    await renderEl(
      <TwoColPerformance
        strengths={{ strengths: [], weaknesses: [] }}
        activity={[{ date: earlyLocalToday.toISOString(), count: 2 }]}
      />
    );
    expect(container.querySelector(`[title="${expectedLocalKey}: 2 activities"]`)).not.toBeNull();

    await renderEl(
      <StreakCalendar days={[{ date: earlyLocalToday.toISOString(), count: 3 }]} streak={1} />
    );
    expect(container.querySelector(`[data-date="${expectedLocalKey}"]`)?.getAttribute("title")).toBe(
      `${expectedLocalKey}: 3 activities`
    );
  });

  it("Mobile & A11y: RecentActivityTimeline uses 2-line mobile card, ErrorReview omits nested main & wraps pagination, LeaderboardRow wraps cleanly", async () => {
    await renderEl(
      <RecentActivityTimeline
        attempts={[
          {
            id: "a1",
            title: "Urban Transportation Systems and Future Infrastructure",
            skill: "Placement",
            dateISO: new Date().toISOString(),
            band: 1.5,
            scoreUnit: "band",
            href: "/placement/a1/result",
          },
        ]}
      />
    );
    const link = container.querySelector("a[href='/placement/a1/result']")!;
    expect(link.className).toContain("flex-col");
    expect(link.className).toContain("sm:flex-row");
    expect(link.textContent).toContain("Urban Transportation Systems and Future Infrastructure");

    mocks.getQuestionTypes.mockResolvedValue({ data: { data: [] } });
    mocks.getWrongAnswers.mockResolvedValue({
      data: {
        data: {
          items: [
            {
              answerId: "a1",
              questionId: "q1",
              questionContent: "Sample",
              questionType: "SHORT_ANSWER",
              skill: "READING",
              sectionTitle: "S1",
              userAnswer: "x",
              correctAnswer: "y",
              attemptDate: "2026-12-05T10:00:00Z",
              examId: "e1",
              attemptId: "at1",
            },
          ],
          total: 120,
          page: 1,
          pageSize: 20,
          statsByType: { SHORT_ANSWER: 120 },
        },
      },
    });
    await renderEl(<ErrorReviewPage />);
    expect(container.querySelector("main")).toBeNull();
    const nav = container.querySelector('nav[aria-label="Error review pagination"]');
    expect(nav).not.toBeNull();
    expect(nav!.className).toContain("flex-wrap");

    await renderEl(
      <LeaderboardRow
        entry={{
          userId: "u1",
          displayName: "IELTS Learner",
          rank: 1,
          level: 4,
          currentStreak: 2,
          totalXp: 1250,
        }}
        index={0}
        isCurrentUser={true}
      />
    );
    expect(container.textContent).toContain("IELTS Learner");
    expect(container.textContent).toContain("You");
    expect(container.firstElementChild?.className).toContain("flex-wrap");
  });
});
