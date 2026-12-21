import { describe, expect, it, vi } from "vitest";
import { completeRoleplaySession, deleteRoleplaySession, getRoleplaySession, listRoleplaySessions,
  sendRoleplayTurnAudio, syncRoleplaySession } from "@/services/roleplay";

const { get, post, remove, postAi } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), remove: vi.fn(), postAi: vi.fn() }));
vi.mock("@/utils/api.customize", () => ({ apisAi: { post: postAi }, apisSpeaking: { get, post, delete: remove } }));

const path = "/speaking/roleplay/sessions";

describe("roleplay API", () => {
  it("saves and reviews history through speaking-service, unwrapping each body", async () => {
    const payload = { externalSessionId: "ai-1", scenarioSlug: "cafe", scenarioTitle: "Café", turns: [] };
    const detail = { id: "db-1", ...payload };
    post.mockResolvedValueOnce({ data: { id: "db-1" } }).mockResolvedValueOnce({ data: detail });
    get.mockResolvedValueOnce({ data: [detail] }).mockResolvedValueOnce({ data: detail });
    remove.mockResolvedValueOnce({ status: 204 });
    expect(await syncRoleplaySession(payload)).toEqual({ id: "db-1" });
    expect(await listRoleplaySessions(12)).toEqual([detail]);
    expect(await getRoleplaySession("db-1")).toBe(detail);
    expect(await completeRoleplaySession("db-1")).toBe(detail);
    await deleteRoleplaySession("db-1");
    expect(post.mock.calls).toEqual([[path, payload], [`${path}/db-1/complete`]]);
    expect(get.mock.calls).toEqual([[path, { params: { limit: 12 } }], [`${path}/db-1`]]);
    expect(remove).toHaveBeenCalledWith(`${path}/db-1`);
  });

  it("sends roleplay audio without a claimed user ID when using gateway auth", async () => {
    postAi.mockResolvedValueOnce({ status: 200 });
    await sendRoleplayTurnAudio({ sessionId: "ai-1", audio: new File(["audio"], "turn.wav") });
    const [url, form] = postAi.mock.calls[0];
    expect(url).toBe("/v1/speaking/roleplay/turn-audio");
    expect(form.get("session_id")).toBe("ai-1");
    expect(form.get("audio").name).toBe("turn.wav");
    expect(form.has("user_id")).toBe(false);
  });
});
