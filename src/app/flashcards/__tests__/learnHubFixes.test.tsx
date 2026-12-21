// @vitest-environment happy-dom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  params: { deckId: "deck-pub-1", id: "intro-ielts-reading" } as Record<string, string>,
  push: vi.fn(),
  back: vi.fn(),
  // vocabulary
  getOwnDecks: vi.fn(),
  getUserSubscriptions: vi.fn(),
  getPublicHandler: vi.fn(),
  getDeckCards: vi.fn(),
  getDueFlashcards: vi.fn(),
  reviewFlashcard: vi.fn(),
  deleteDeck: vi.fn(),
  publishDeck: vi.fn(),
  unsubscribeDeck: vi.fn(),
  subscribeDeck: vi.fn(),
  saveWordToFlashcardDeck: vi.fn(),
  // courses
  getCourses: vi.fn(),
  getCourseBySlug: vi.fn(),
  getLessonsBySlug: vi.fn(),
  getLessonById: vi.fn(),
  getMyCourseProgress: vi.fn(),
  enrollCourse: vi.fn(),
  completeLesson: vi.fn(),
  // dictionary
  lookupDictionary: vi.fn(),
  suggestDictionary: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useParams: () => mocks.params,
  useRouter: () => ({ push: mocks.push, replace: vi.fn(), back: mocks.back }),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

vi.mock("framer-motion", () => ({
  useReducedMotion: () => false,
  motion: new Proxy(
    {},
    {
      get: (_t, prop) => {
        const Tag = String(prop) as keyof React.JSX.IntrinsicElements;
        return function Shim({
          children,
          initial: _i,
          animate: _a,
          transition: _tr,
          ...rest
        }: Record<string, unknown>) {
          return React.createElement(Tag, rest, children as React.ReactNode);
        };
      },
    }
  ),
}));

vi.mock("@/services/vocabulary", () => ({
  getOwnDecks: mocks.getOwnDecks,
  getUserSubscriptions: mocks.getUserSubscriptions,
  getPublicHandler: mocks.getPublicHandler,
  getDeckCards: mocks.getDeckCards,
  getDueFlashcards: mocks.getDueFlashcards,
  reviewFlashcard: mocks.reviewFlashcard,
  deleteDeck: mocks.deleteDeck,
  publishDeck: mocks.publishDeck,
  unsubscribeDeck: mocks.unsubscribeDeck,
  subscribeDeck: mocks.subscribeDeck,
  saveWordToFlashcardDeck: mocks.saveWordToFlashcardDeck,
}));

vi.mock("@/services/courses", async () => {
  const actual = await vi.importActual<typeof import("@/services/courses")>("@/services/courses");
  return {
    ...actual,
    getCourses: mocks.getCourses,
    getCourseBySlug: mocks.getCourseBySlug,
    getLessonsBySlug: mocks.getLessonsBySlug,
    getLessonById: mocks.getLessonById,
    getMyCourseProgress: mocks.getMyCourseProgress,
    enrollCourse: mocks.enrollCourse,
    completeLesson: mocks.completeLesson,
  };
});

vi.mock("@/services/dictionary", async () => {
  const actual = await vi.importActual<typeof import("@/services/dictionary")>("@/services/dictionary");
  return {
    ...actual,
    lookupDictionary: mocks.lookupDictionary,
    suggestDictionary: mocks.suggestDictionary,
  };
});

import FlashcardsPage from "../page";
import ExploreDecksPage from "../explore/page";
import StudyPage from "../[deckId]/page";
import CoursesPage from "@/app/courses/page";
import CourseDetailPage from "@/app/courses/[id]/page";
import CourseLearnPage from "@/app/courses/[id]/learn/page";
import DictionaryPage from "@/app/dictionary/page";
import { useUserStore } from "@/stores/userStore";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

const tick = (ms = 25) => new Promise((r) => setTimeout(r, ms));

async function mount(node: React.ReactElement) {
  await act(async () => {
    root.render(node);
    await tick(30);
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  useUserStore.setState({ user: { id: "user-1", email: "u@test.com", roles: ["USER"] } as any });
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

describe("Learn Hub P0/P1/P2 fixes", () => {
  it("StudyPage strips *Example:* markdown bullets, avoids duplicate flip buttons, and reports HTTP 403 accurately", async () => {
    mocks.getDueFlashcards.mockResolvedValue({ data: { data: [] } });
    mocks.getDeckCards.mockResolvedValue({
      data: [
        {
          id: "c1",
          idx: 1,
          frontMd: "**Furthermore**",
          backMd: "In addition; moreover.\n\n*Example:* Furthermore, evidence supports this.",
          hintMd: "Linking word",
        },
      ],
    });
    mocks.getOwnDecks.mockResolvedValue({ data: { data: [] } });
    mocks.getUserSubscriptions.mockResolvedValue({ data: { data: [] } });
    mocks.getPublicHandler.mockResolvedValue({ data: [{ id: "deck-pub-1", title: "Writing" }] });
    mocks.reviewFlashcard.mockRejectedValue({ response: { status: 403, data: {} } });

    await mount(<StudyPage />);

    // Only one flip button ("Show Answer"), not a duplicate "Flip Card" button
    const buttonsBeforeFlip = Array.from(container.querySelectorAll("button")).map((b) => b.textContent ?? "");
    expect(buttonsBeforeFlip.some((t) => t.includes("Flip Card"))).toBe(false);
    const showAnsBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Show Answer")
    )!;
    await act(async () => {
      showAnsBtn.click();
      await tick(15);
    });

    // Clean example without raw "* " prefix or stray "*"
    expect(container.textContent).toContain("Furthermore, evidence supports this.");
    expect(container.textContent).not.toContain("* Furthermore");

    const goodBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Good")
    )!;
    await act(async () => {
      goodBtn.click();
      await tick(20);
    });

    const alertText = container.querySelector('[role="alert"]')?.textContent ?? "";
    expect(alertText).toContain("403");
    expect(alertText.toLowerCase()).not.toContain("check your connection");
  });

  it("/flashcards displays real word counts & mastery % and requires confirmation before deleting a deck", async () => {
    mocks.getOwnDecks.mockResolvedValue({
      data: {
        data: [
          {
            id: "d-own-1",
            userId: "user-1",
            title: "My IELTS Words",
            slug: "my-ielts-words",
            status: "DRAFT",
            category: "IELTS",
            cardCount: 12,
            dueCount: 4,
            mastery: 67,
          },
        ],
      },
    });
    mocks.deleteDeck.mockResolvedValue({ data: { isSuccess: true } });

    await mount(<FlashcardsPage />);

    expect(container.textContent).toContain("12 words");
    expect(container.textContent).toContain("67%");
    expect(container.textContent).toContain("4 due");

    const deleteBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Delete"
    )!;
    await act(async () => {
      deleteBtn.click();
      await tick(15);
    });

    // Must NOT delete immediately without confirmation
    expect(mocks.deleteDeck).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("Delete Deck?");

    const confirmBtn = Array.from(document.body.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Delete Deck"
    )!;
    await act(async () => {
      confirmBtn.click();
      await tick(20);
    });

    expect(mocks.deleteDeck).toHaveBeenCalledWith("d-own-1");
  });

  it("/flashcards/explore includes Speaking filter and shows deck word counts", async () => {
    mocks.getPublicHandler.mockResolvedValue({
      data: [
        {
          id: "d-spk",
          title: "IELTS Speaking Conversations",
          description: "Natural phrases",
          category: "speaking",
          cardCount: 15,
        },
      ],
    });
    mocks.getUserSubscriptions.mockResolvedValue({ data: { data: [] } });

    await mount(<ExploreDecksPage />);

    const options = Array.from(container.querySelectorAll("select option")).map((o) => o.textContent);
    expect(options).toContain("Speaking");
    expect(container.textContent).toContain("15 words");
    expect(container.textContent).toContain("Natural phrases");
  });

  it("/courses IELTS filter matches seeded category 'IELTS' and hydrates progress badges", async () => {
    mocks.getCourses.mockResolvedValue({
      data: {
        data: [
          {
            id: "c-1",
            slug: "intro-ielts-reading",
            title: "IELTS Academic Reading Foundations",
            category: "IELTS",
            level: "B1",
            status: "PUBLISHED",
          },
        ],
      },
    });
    mocks.getMyCourseProgress.mockResolvedValue({
      data: {
        data: {
          courses: [
            {
              courseId: "c-1",
              slug: "intro-ielts-reading",
              title: "IELTS Academic Reading Foundations",
              totalLessons: 1,
              completedLessons: 1,
              percent: 100,
              completedLessonIds: ["l-1"],
            },
          ],
        },
      },
    });

    await mount(<CoursesPage />);

    const ieltsBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "IELTS"
    )!;
    expect(ieltsBtn).toBeTruthy();
    await act(async () => {
      ieltsBtn.click();
      await tick(10);
    });

    expect(container.textContent).toContain("IELTS Academic Reading Foundations");
    expect(container.textContent).toContain("100%");
    expect(container.textContent).toContain("Review →");
  });

  it("/courses/[id] hydrates .courses progress, shows Completed CTA once, and fixes '1 Lesson' pluralization", async () => {
    mocks.getCourseBySlug.mockResolvedValue({
      data: {
        data: [
          {
            id: "c-1",
            slug: "intro-ielts-reading",
            title: "IELTS Academic Reading Foundations",
            category: "IELTS",
            level: "B1",
            status: "PUBLISHED",
            lessons: [{ id: "l-1", idx: 1, title: "Skimming", durationMin: 15 }],
          },
        ],
      },
    });
    mocks.getMyCourseProgress.mockResolvedValue({
      data: {
        data: {
          courses: [
            {
              courseId: "c-1",
              slug: "intro-ielts-reading",
              title: "IELTS Academic Reading Foundations",
              totalLessons: 1,
              completedLessons: 1,
              percent: 100,
              completedLessonIds: ["l-1"],
            },
          ],
        },
      },
    });

    await mount(<CourseDetailPage />);

    expect(container.textContent).toContain("Completed · Review Course");
    expect(container.textContent).toContain("100%");
    expect(container.textContent).toContain("1 / 1 lesson completed");
    expect(container.textContent).not.toContain("Enroll & Start Course");
    // Singular "Lesson" in stats card
    const statsLabels = Array.from(container.querySelectorAll("span")).map((s) => s.textContent?.trim());
    expect(statsLabels).toContain("Lesson");
    expect(statsLabels).not.toContain("Lessons");
    // Not duplicated for a 1-lesson course
    const ctaButtons = Array.from(container.querySelectorAll("button")).filter((b) =>
      b.textContent?.includes("Completed · Review Course")
    );
    expect(ctaButtons).toHaveLength(1);
  });

  it("/courses/[id]/learn hydrates completed lessons from backend /progress without redundant enroll or duplicate getbyslug", async () => {
    mocks.getCourseBySlug.mockResolvedValue({
      data: {
        data: [
          {
            id: "c-1",
            slug: "intro-ielts-reading",
            title: "IELTS Academic Reading Foundations",
            lessons: [{ id: "l-1", idx: 1, title: "Skimming", contentMd: "Hello", durationMin: 15 }],
          },
        ],
      },
    });
    mocks.getMyCourseProgress.mockResolvedValue({
      data: {
        data: {
          courses: [
            {
              courseId: "c-1",
              slug: "intro-ielts-reading",
              title: "IELTS Academic Reading Foundations",
              totalLessons: 1,
              completedLessons: 1,
              percent: 100,
              completedLessonIds: ["l-1"],
            },
          ],
        },
      },
    });

    await mount(<CourseLearnPage />);

    expect(mocks.getCourseBySlug).toHaveBeenCalledTimes(1);
    expect(mocks.getMyCourseProgress).toHaveBeenCalledWith("user-1");
    expect(mocks.enrollCourse).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Lesson Completed");
    expect(container.textContent).toContain("100%");
  });

  it("/dictionary links result to /dictionary/[id], prevents duplicate flashcard saves, and notifies when audio & TTS voices are unavailable", async () => {
    mocks.lookupDictionary.mockResolvedValue({
      id: 42,
      word: "mitigate",
      pos: "verb",
      pronunciations: [{ region: "UK", ipa: "/ˈmɪt.ɪ.ɡeɪt/", mp3Url: null }],
      senses: [{ id: "s1", definitionEn: "make less severe", examples: ["Mitigate risks."], labels: [] }],
      forms: [],
    });
    mocks.saveWordToFlashcardDeck.mockResolvedValue({ alreadyExists: false });

    // Simulate 0 TTS voices installed
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: { getVoices: () => [], cancel: vi.fn(), speak: vi.fn() },
    });

    await mount(<DictionaryPage />);

    const chip = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Mitigate"
    )!;
    await act(async () => {
      chip.click();
      await tick(25);
    });

    // Clickable link to /dictionary/42
    const detailLink = container.querySelector('a[href="/dictionary/42"]');
    expect(detailLink).toBeTruthy();

    // Audio click with null mp3Url and 0 TTS voices shows notice
    const audioBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("/ˈmɪt.ɪ.ɡeɪt/")
    )!;
    await act(async () => {
      audioBtn.click();
      await tick(10);
    });
    expect(container.textContent).toContain("Audio unavailable");

    // Save to Flashcard transitions to disabled "Saved ✓" and ignores second click
    const saveBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Save to Flashcard")
    )!;
    await act(async () => {
      saveBtn.click();
      await tick(20);
    });
    expect(mocks.saveWordToFlashcardDeck).toHaveBeenCalledTimes(1);
    const savedBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Saved ✓")
    )!;
    expect(savedBtn).toBeTruthy();
    expect(savedBtn.disabled).toBe(true);
    await act(async () => {
      savedBtn.click();
      await tick(10);
    });
    expect(mocks.saveWordToFlashcardDeck).toHaveBeenCalledTimes(1);
  });
});
