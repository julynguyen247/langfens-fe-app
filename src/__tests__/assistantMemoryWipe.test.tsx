import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => {
  const user: { id: string; consentAiMemory?: boolean; email: string } = {
    id: "synthetic-user", consentAiMemory: true, email: "test@example.invalid",
  };
  return {
    user, fetchUser: vi.fn(async () => user),
    wipe: vi.fn(async () => ({ removed: 1 })),
    send: vi.fn(),
    update: vi.fn(),
    params: new URLSearchParams(),
    router: { push: vi.fn(), replace: vi.fn() },
  };
});
vi.mock("next/navigation", () => ({ useRouter: () => m.router, useSearchParams: () => m.params }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...others }: React.ComponentProps<"a">) => <a href={href} {...others}>{children}</a>,
}));
vi.mock("@/stores/userStore", () => ({
  useUserStore: (fn: (state: unknown) => unknown) => fn({ user: m.user, fetchUser: m.fetchUser }),
}));
vi.mock("@/services/assistant", () => ({
  listAssistantMemory: vi.fn(async () => ({ facts: [] })),
  patchAssistantMemory: vi.fn(), deleteAssistantMemoryFact: vi.fn(), wipeAssistantMemory: m.wipe,
  formatAssistantError: () => "error", buildVoiceAssistantWsUrl: vi.fn(),
  confirmAssistantAction: vi.fn(), getToolResultError: vi.fn(),
  isServiceDegradedError: vi.fn(), sendAssistantMessage: m.send,
}));
vi.mock("@/services/roleplay", () => ({ listRoleplaySessions: vi.fn(async () => []), deleteRoleplaySession: vi.fn() }));
vi.mock("@/services/pronunciation", () => ({ listPronunciationSummaries: vi.fn(async () => []), deletePronunciation: vi.fn() }));
vi.mock("@/services/auth", () => ({ deleteMe: vi.fn(), updateMeProfile: m.update, wipeAllClientAuthAndStorage: vi.fn() }));
vi.mock("@/lib/speech", () => ({ speakPronunciationModel: vi.fn(), stopSpeech: vi.fn() }));
vi.mock("@/components/roleplay/MicPreflightCheck", () => ({ MicPreflightCheck: () => null }));

import MemoryPrivacyPage from "@/app/settings/memory-privacy/page";
import AssistantPage from "@/app/assistant/page";
import { assistantSessionGenerationKey, assistantSessionKey } from "@/utils/assistantSessionStorage";

const userId = "synthetic-user";
const marker = "Synthetic chat marker C07";
const key = assistantSessionKey(userId);
const outbox = "langfens:roleplay-outbox:v1:synthetic-user";
const otherKey = assistantSessionKey("other-fixture-user");
const tick = () => new Promise((resolve) => setTimeout(resolve, 20));

function seedChat() {
  localStorage.setItem(key, JSON.stringify({ mode: "tutor", sessionId: "fixture", messages: [
    { id: "s-1", role: "user", text: marker, mode: "tutor" },
  ], memoryCount: 1 }));
}

describe("C07 assistant client memory wipe / C06 opt-in", () => {
  const mounts: { container: HTMLElement; root: Root }[] = [];
  async function mount(component: React.ReactNode) {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    mounts.push({ container, root });
    await act(async () => { root.render(component); await tick(); });
    return { container, root };
  }
  async function click(container: HTMLElement, label: string) {
    const button = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.trim() === label);
    expect(button).toBeDefined();
    await act(async () => { button!.click(); await tick(); });
  }
  async function wipe(container: HTMLElement) {
    await click(container, "Clear All AI Memory");
    await click(container, "Clear All Memory");
  }
  beforeEach(() => {
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.resetAllMocks();
    m.fetchUser.mockResolvedValue(m.user);
    m.wipe.mockResolvedValue({ removed: 1 });
    m.user.id = userId;
    m.user.consentAiMemory = true;
    localStorage.clear();
    seedChat();
    localStorage.setItem(outbox, JSON.stringify({ fixture: true }));
    localStorage.setItem(otherKey, "unrelated-user");
    localStorage.setItem("unrelated.preference", "keep");
    Element.prototype.scrollIntoView = vi.fn();
  });
  afterEach(async () => {
    for (const { container, root } of mounts.splice(0)) {
      await act(async () => root.unmount());
      container.remove();
    }
  });
  it("clears the active and legacy chat, preserves other users and unrelated settings, gives a fresh page", async () => {
    localStorage.setItem(assistantSessionKey(null), "legacy-fixture");
    const { container } = await mount(<MemoryPrivacyPage />);
    await wipe(container);
    const success = container.textContent?.includes("All saved AI Tutor memories have been cleared.");
    expect(m.wipe).toHaveBeenCalledTimes(1);
    expect(success).toBe(true);
    expect(localStorage.getItem(outbox)).toBeNull();
    expect(localStorage.getItem(key)).toBeNull();
    expect(localStorage.getItem(assistantSessionKey(null))).toBeNull();
    expect(localStorage.getItem(otherKey)).toBe("unrelated-user");
    expect(localStorage.getItem("unrelated.preference")).toBe("keep");
    const fresh = await mount(<AssistantPage />);
    const visible = fresh.container.textContent?.includes(marker);
    expect(visible).toBe(false);
    console.log("C07 AFTER (actual React + happy-dom; stub API): success=", success,
      "assistant storage absent=", localStorage.getItem(key) === null, "outbox absent=", localStorage.getItem(outbox) === null,
      "fresh marker visible=", visible, "other scope and setting preserved=true");
  });
  it("resets a mounted chat and ignores a reply completed after a wipe", async () => {
    const assistant = await mount(<AssistantPage />);
    expect(assistant.container.textContent).toContain(marker);
    let complete!: (value: unknown) => void;
    m.send.mockReturnValueOnce(new Promise(resolve => { complete = resolve; }));
    // The existing loaded chat exposes starter actions only while empty; submit
    // via the actual message input and React input event.
    const input = assistant.container.querySelector<HTMLInputElement>('[aria-label="Message for AI Assistant"]')!;
    expect(input).toBeTruthy();
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!;
      setter.call(input, "Synthetic pending prompt");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await tick();
    });
    // Reset just the mounted chat via the settings page, then complete any
    // pending request from the old component instance.
    const form = input.closest("form")!;
    await act(async () => { form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); await tick(); });
    expect(m.send).toHaveBeenCalledTimes(1);
    const settings = await mount(<MemoryPrivacyPage />);
    await wipe(settings.container);
    await act(async () => { complete({ session_id: "stale", reply: "Late synthetic reply", mode: "tutor", memory_facts_count: 1 }); await tick(); });
    expect(assistant.container.textContent).not.toContain(marker);
    expect(assistant.container.textContent).not.toContain("Late synthetic reply");
    expect(localStorage.getItem(key)).toBeNull();
    console.log("C07 mounted cache + delayed reply invalidated; no stale write");
  });
  it("does not discard local data when server wipe fails", async () => {
    m.wipe.mockRejectedValueOnce(new Error("stub failure"));
    const { container } = await mount(<MemoryPrivacyPage />);
    await wipe(container);
    expect(container.textContent).not.toContain("All saved AI Tutor memories have been cleared.");
    expect(localStorage.getItem(key)).not.toBeNull();
    expect(localStorage.getItem(outbox)).not.toBeNull();
  });
  it("isolates user switches and reacts to a different tab's generation change", async () => {
    const assistant = await mount(<AssistantPage />);
    expect(assistant.container.textContent).toContain(marker);
    await act(async () => {
      localStorage.setItem(assistantSessionGenerationKey(userId), "other-tab-wipe");
      localStorage.removeItem(key);
      window.dispatchEvent(new StorageEvent("storage", { key: assistantSessionGenerationKey(userId), newValue: "other-tab-wipe" }));
      await tick();
    });
    expect(assistant.container.textContent).not.toContain(marker);
    seedChat(); // stale payload from a tab racing with the wipe (old generation)
    const fresh = await mount(<AssistantPage />);
    expect(fresh.container.textContent).not.toContain(marker);
    // Remount under a different scope: the old marker never gets persisted there.
    localStorage.removeItem(otherKey);
    localStorage.setItem(key, JSON.stringify({ generation: "other-tab-wipe", mode: "tutor",
      sessionId: "new", messages: [{ id: "new", role: "user", text: "New legitimate session", mode: "tutor" }] }));
    m.user.id = "other-fixture-user";
    await act(async () => { assistant.root.render(<AssistantPage />); await tick(); });
    expect(assistant.container.textContent).not.toContain(marker);
    expect(localStorage.getItem(otherKey)).toBeNull();
    expect(localStorage.getItem(key)).not.toBeNull();
  });
  it("defaults missing consent to off and explicit click opts in (C06)", async () => {
    delete m.user.consentAiMemory;
    m.update.mockResolvedValue(null);
    const { container } = await mount(<MemoryPrivacyPage />);
    const toggle = container.querySelector<HTMLButtonElement>("button[aria-pressed]")!;
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    await act(async () => { toggle.click(); await tick(); });
    expect(m.update).toHaveBeenCalledWith({ consentAiMemory: true });
    console.log("C06 UI: omitted consent OFF; explicit click requests opt-in");
  });
});
