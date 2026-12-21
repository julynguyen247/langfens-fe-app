// @vitest-environment happy-dom
import React, { act, Suspense } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AxiosError, AxiosHeaders } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pathname: "/analytics",
  params: { deckId: "deck-1" },
  sendAssistantMessage: vi.fn(),
  confirmAssistantAction: vi.fn(),
  reviewFlashcard: vi.fn(),
  getDeckCards: vi.fn(),
  getDueFlashcards: vi.fn(),
  getOwnDecks: vi.fn(),
  getUserSubscriptions: vi.fn(),
  getPublicHandler: vi.fn(),
  lookupDictionary: vi.fn(),
  suggestDictionary: vi.fn(),
  playDictionaryPronunciation: vi.fn(),
  enrichWord: vi.fn(),
  clearBlobUrl: vi.fn(),
  startRecording: vi.fn(),
  stopRecording: vi.fn(),
  recorderBlobUrl: "blob:user-recording-1" as string | undefined,
  webmToWavFile: vi.fn(),
  validateAudioBlob: vi.fn(),
  audioSubmitFromUrl: vi.fn(),
  authPost: vi.fn(),
  getFullExamForEditor: vi.fn(),
  getExamReviewStatus: vi.fn(),
  updateQuestion: vi.fn(),
  updateOption: vi.fn(),
  createOption: vi.fn(),
  deleteOption: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => mocks.pathname,
  useSearchParams: () => new URLSearchParams(),
  useParams: () => mocks.params,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  motion: {
    aside: ({ children, ...props }: React.HTMLAttributes<HTMLElement>) => <aside {...props}>{children}</aside>,
    div: ({ children, ...props }: React.HTMLAttributes<HTMLDivElement>) => <div {...props}>{children}</div>,
  },
}));

vi.mock("@/app/speaking/roleplay/useScopedAudioRecorder", () => ({
  useScopedAudioRecorder: () => ({
    status: "stopped",
    recorderError: "",
    startRecording: mocks.startRecording,
    stopRecording: mocks.stopRecording,
    mediaBlobUrl: mocks.recorderBlobUrl,
    clearBlobUrl: mocks.clearBlobUrl,
  }),
}));

vi.mock("@/components/VoiceWaveAnimation", () => ({
  default: () => <div data-testid="voice-wave" />,
}));

vi.mock("@/utils/audio", async () => {
  const actual = await vi.importActual<typeof import("@/utils/audio")>("@/utils/audio");
  return {
    ...actual,
    webmToWavFile: mocks.webmToWavFile,
    validateAudioBlob: mocks.validateAudioBlob,
  };
});

vi.mock("@/services/speaking", () => ({
  audioSubmitFromUrl: mocks.audioSubmitFromUrl,
}));

vi.mock("@/services/assistant", async () => {
  const actual = await vi.importActual<typeof import("@/services/assistant")>("@/services/assistant");
  return {
    ...actual,
    sendAssistantMessage: mocks.sendAssistantMessage,
    confirmAssistantAction: mocks.confirmAssistantAction,
  };
});

vi.mock("@/services/vocabulary", () => ({
  reviewFlashcard: mocks.reviewFlashcard,
  getDeckCards: mocks.getDeckCards,
  getDueFlashcards: mocks.getDueFlashcards,
  getOwnDecks: mocks.getOwnDecks,
  getUserSubscriptions: mocks.getUserSubscriptions,
  getPublicHandler: mocks.getPublicHandler,
  enrichWord: mocks.enrichWord,
}));

vi.mock("@/services/dictionary", () => ({
  lookupDictionary: mocks.lookupDictionary,
  suggestDictionary: mocks.suggestDictionary,
  playDictionaryPronunciation: mocks.playDictionaryPronunciation,
}));

vi.mock("@/utils/api.customize", () => ({
  apisAuth: { post: mocks.authPost },
  apisSpeaking: { post: vi.fn(), get: vi.fn(), delete: vi.fn() },
  apisAttempt: { post: vi.fn(), get: vi.fn(), put: vi.fn(), delete: vi.fn() },
  apisExam: { post: vi.fn(), get: vi.fn(), put: vi.fn(), delete: vi.fn() },
  apisVocabulary: { post: vi.fn(), get: vi.fn(), put: vi.fn(), delete: vi.fn() },
  apisDictionary: { post: vi.fn(), get: vi.fn() },
  apisAdmin: { post: vi.fn(), get: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

vi.mock("@/app/admin/_lib/adminApi", async () => {
  const actual = await vi.importActual<typeof import("@/app/admin/_lib/adminApi")>("@/app/admin/_lib/adminApi");
  return {
    ...actual,
    getFullExamForEditor: mocks.getFullExamForEditor,
    getExamReviewStatus: mocks.getExamReviewStatus,
    updateQuestion: mocks.updateQuestion,
    updateOption: mocks.updateOption,
    createOption: mocks.createOption,
    deleteOption: mocks.deleteOption,
  };
});

vi.mock("@/app/admin/_lib/adminAuth", () => ({
  getStoredAdminUser: () => ({ id: "admin-1", roles: ["ADMIN"] }),
  isAdminRole: () => true,
}));

import { CopilotDrawer } from "@/components/copilot/CopilotDrawer";
import AudioRecorderBar from "@/app/speaking/roleplay/AudioRecorderBar";
import WritingAssistRail from "@/app/do-test/[skill]/[attemptId]/components/writing/WritingAssistRail";
import StudyPage from "@/app/flashcards/[deckId]/page";
import AdminExamDetailPage from "@/app/admin/exams/[id]/page";
import { logoutAndWipe } from "@/services/auth";
import { getToken, setTokenCookie } from "@/utils/cookie";
import { useUserStore } from "@/stores/userStore";
import { useAttemptStore } from "@/stores/useAttemptStore";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let container: HTMLDivElement;

const tick = async (ms = 20) => {
  await new Promise((r) => setTimeout(r, ms));
};

async function renderEl(el: React.ReactNode) {
  await act(async () => {
    root.render(el);
    await tick(30);
  });
}

function makeAxiosStatusError(status: number, data: Record<string, unknown>) {
  return new AxiosError(
    `HTTP ${status}`,
    "ERR_BAD_REQUEST",
    undefined,
    undefined,
    {
      status,
      statusText: String(status),
      headers: new AxiosHeaders(),
      config: { headers: new AxiosHeaders() },
      data,
    }
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.pathname = "/analytics";
  mocks.recorderBlobUrl = "blob:user-recording-1";
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  Element.prototype.scrollIntoView = vi.fn();
  useUserStore.setState({ user: { id: "user-1", email: "u@test.com", roles: ["USER"] } as any });
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

describe("Wave 2 Frontend Regression Suite", () => {
  it("SM-2 StudyPage maps again=1, hard=3, good=4, easy=5 on reviewFlashcard", async () => {
    const cardsPayload = [
      { id: "c1", deckId: "deck-1", idx: 1, frontMd: "ubiquitous", backMd: "everywhere" },
      { id: "c2", deckId: "deck-1", idx: 2, frontMd: "ephemeral", backMd: "short-lived" },
      { id: "c3", deckId: "deck-1", idx: 3, frontMd: "pragmatic", backMd: "practical" },
      { id: "c4", deckId: "deck-1", idx: 4, frontMd: "lucid", backMd: "clear" },
    ];
    mocks.getDueFlashcards.mockResolvedValue({ data: { data: cardsPayload } });
    mocks.getDeckCards.mockResolvedValue({ data: { data: cardsPayload } });
    mocks.getOwnDecks.mockResolvedValue({ data: { data: [{ id: "deck-1", title: "Academic" }] } });
    mocks.getUserSubscriptions.mockResolvedValue({ data: { data: [] } });
    mocks.reviewFlashcard.mockResolvedValue({ data: { data: { nextDue: "2026-12-10T00:00:00Z" } } });

    await renderEl(<StudyPage />);

    const expected: Array<[string, number]> = [
      ["Again", 1],
      ["Hard", 3],
      ["Good", 4],
      ["Easy", 5],
    ];

    for (const [label, expectedGrade] of expected) {
      const flipBtn = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("Show Answer")
      );
      if (flipBtn) {
        await act(async () => {
          flipBtn.click();
          await tick(10);
        });
      }
      const gradeBtn = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.includes(label)
      )!;
      expect(gradeBtn).toBeTruthy();
      await act(async () => {
        gradeBtn.click();
        await tick(15);
      });
      const lastCall = mocks.reviewFlashcard.mock.calls.at(-1)!;
      expect(lastCall[2]).toBe(expectedGrade);
    }

    expect(mocks.reviewFlashcard).toHaveBeenCalledTimes(4);
    expect(mocks.reviewFlashcard.mock.calls.map((c) => c[2])).toEqual([1, 3, 4, 5]);
  });

  it("CopilotDrawer locks composer cleanly on 403 EXAM_IN_PROGRESS", async () => {
    setTokenCookie("header.payload.sig");
    mocks.sendAssistantMessage.mockRejectedValue(
      makeAxiosStatusError(403, { detail: "EXAM_IN_PROGRESS: active exam attempt" })
    );

    await renderEl(<CopilotDrawer defaultOpen />);

    const input = container.querySelector<HTMLInputElement>("input")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        input,
        "Help me answer question 1"
      );
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });

    const form = container.querySelector("form")!;
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await tick(20);
    });

    const alertText = container.querySelector('[role="alert"]')?.textContent ?? "";
    expect(alertText).toContain("403");
    expect(alertText).toContain("Exam In Progress Lock");
    expect(container.querySelector<HTMLInputElement>("input")!.disabled).toBe(true);
    const sendBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.trim() === "Send"
    )!;
    expect(sendBtn.disabled).toBe(true);
  });

  it("AudioRecorderBar preserves mediaBlobUrl and playback on 413 and 503 upload failures", async () => {
    const fakeWav = new File(["RIFFwav"], "clip.wav", { type: "audio/wav" });
    mocks.webmToWavFile.mockResolvedValue(fakeWav);
    mocks.validateAudioBlob.mockReturnValue(undefined);

    // 1. 413 Payload Too Large
    const onSend413 = vi.fn().mockRejectedValue(makeAxiosStatusError(413, { detail: "Too large" }));
    await renderEl(<AudioRecorderBar onSendAudio={onSend413} />);

    const sendBtn1 = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Send Voice")
    )!;
    await act(async () => {
      sendBtn1.click();
      await tick(20);
    });

    expect(mocks.clearBlobUrl).not.toHaveBeenCalled();
    expect(container.querySelector("audio")?.getAttribute("src")).toBe("blob:user-recording-1");
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("25 MiB");
    expect(container.textContent).toContain("Retry Send Voice");

    // 2. 503 Service Unavailable
    const onSend503 = vi.fn().mockRejectedValue(makeAxiosStatusError(503, { detail: "Unavailable" }));
    await renderEl(<AudioRecorderBar onSendAudio={onSend503} />);
    const sendBtn2 = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Send Voice")
    )!;
    await act(async () => {
      sendBtn2.click();
      await tick(20);
    });

    expect(mocks.clearBlobUrl).not.toHaveBeenCalled();
    expect(container.querySelector("audio")?.getAttribute("src")).toBe("blob:user-recording-1");
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("503");
  });

  it("logoutAndWipe clears localStorage, sessionStorage, access_token cookie, and Zustand stores", async () => {
    setTokenCookie("jwt.secret.token");
    window.localStorage.setItem("draft_essay_1", "unsaved user essay");
    window.sessionStorage.setItem("active_attempt_meta", "123");
    useAttemptStore.setState({ byId: { "att-1": { attemptId: "att-1" } as any } });
    mocks.authPost.mockRejectedValue(new Error("network offline"));

    await logoutAndWipe();

    expect(mocks.authPost).toHaveBeenCalledWith("/auth/logout");
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
    expect(getToken()).toBeNull();
    expect(useUserStore.getState().user).toBeNull();
    expect(useAttemptStore.getState().byId).toEqual({});
    expect(useAttemptStore.getState().answeredIdsByAttempt).toEqual({});
  });

  it("WritingAssistRail translates via internal dictionary/enrichWord with zero external mymemory fetch calls", async () => {
    const fetchSpy = vi.fn();
    const origFetch = global.fetch;
    global.fetch = fetchSpy as any;
    mocks.lookupDictionary.mockResolvedValue(null);
    mocks.enrichWord.mockResolvedValue({ definitionVi: "kiên cường", definition: "resilient" });

    try {
      await renderEl(<WritingAssistRail open onClose={vi.fn()} />);

      const translateTab = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.trim() === "Translate"
      )!;
      await act(async () => {
        translateTab.click();
        await tick(10);
      });

      const textarea = container.querySelector("textarea")!;
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(
          textarea,
          "resilient"
        );
        textarea.dispatchEvent(new Event("input", { bubbles: true }));
      });

      const translateBtn = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("Translate to Vietnamese")
      )!;
      await act(async () => {
        translateBtn.click();
        await tick(20);
      });

      expect(fetchSpy).not.toHaveBeenCalled();
      expect(mocks.enrichWord).toHaveBeenCalledWith("resilient");
      expect(container.textContent).toContain("kiên cường");
    } finally {
      global.fetch = origFetch;
    }
  });

  it("/admin/exams/[id] preserves GroupId, WordList, ModelAnswers, KcTag, EvidenceJson when saving edited question", async () => {
    const preservedExam = {
      id: "exam-1",
      slug: "reading-1",
      title: "Reading Exam 1",
      category: "IELTS",
      level: "B2",
      durationMin: 60,
      status: "DRAFT",
      sections: [
        {
          id: "sec-1",
          examId: "exam-1",
          idx: 1,
          title: "Section 1",
          passageMd: "Passage text here.",
          instructionsMd: "Read carefully.",
          questionGroups: [
            {
              id: "grp-keep-1",
              sectionId: "sec-1",
              idx: 1,
              startIdx: 1,
              endIdx: 1,
              instructionMd: "Questions 1",
            },
          ],
          questions: [
            {
              id: "q-keep-1",
              sectionId: "sec-1",
              groupId: "grp-keep-1",
              idx: 1,
              type: "SUMMARY_COMPLETION",
              skill: "READING",
              difficulty: 2,
              promptMd: "Fill [1]",
              explanationMd: "Explicit in paragraph 1.",
              wordList: ["climate", "erosion"],
              modelAnswers: ["climate"],
              kcTag: "reading.summary",
              evidenceJson: '{"quote":"coastal erosion"}',
              blankAcceptTexts: { "1": ["climate"] },
              options: [],
            },
          ],
        },
      ],
    };

    mocks.getFullExamForEditor.mockResolvedValue(preservedExam);
    mocks.getExamReviewStatus.mockResolvedValue(null);
    mocks.updateQuestion.mockResolvedValue({});

    const resolvedParams = Promise.resolve({ id: "exam-1" });
    await act(async () => {
      root.render(
        <Suspense fallback={<div>Loading</div>}>
          <AdminExamDetailPage params={resolvedParams} />
        </Suspense>
      );
      await tick(40);
    });

    const saveQuestionBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Save Question")
    );
    expect(saveQuestionBtn).toBeTruthy();

    await act(async () => {
      saveQuestionBtn!.click();
      await tick(30);
    });

    expect(mocks.updateQuestion).toHaveBeenCalledTimes(1);
    const [savedQId, dto] = mocks.updateQuestion.mock.calls[0];
    expect(savedQId).toBe("q-keep-1");
    expect(dto.GroupId).toBe("grp-keep-1");
    expect(dto.WordList).toEqual(["climate", "erosion"]);
    expect(dto.ModelAnswers).toEqual(["climate"]);
    expect(dto.KcTag).toBe("reading.summary");
    expect(dto.EvidenceJson).toBe('{"quote":"coastal erosion"}');
  });
});
