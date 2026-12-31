import { apisAi, apisSpeaking } from "../utils/api.customize";
import { validateAudioBlob } from "../utils/audio";

// YARP adds the downstream /api prefix for apisAi requests.
const roleplayPath = "/v1/speaking/roleplay";

export type RoleplayMode = "roleplay" | "socratic" | "ielts_mock";

export type RoleplayScenario = {
  id: string;
  slug: string;
  title: string;
  difficulty: "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
  ielts_part: "PART_1" | "PART_2" | "PART_3" | "SITUATIONAL";
  context: string;
  user_role: string;
  agent_role: string;
  opening_prompt: string;
  target_vocabulary: string[];
  target_grammar: string[];
  suggested_topics: string[];
  duration_min: number;
  turn_count_target: number;
};

export type RoleplayTurnMessage = {
  speaker: "user" | "agent";
  text: string;
  turn_index: number;
  timestamp: string;
};

export type RoleplayStartPayload = {
  user_id?: string;
  scenario_slug: string;
  mode?: RoleplayMode;
};

export type RoleplayStartResponse = {
  session_id: string;
  user_id: string;
  scenario: RoleplayScenario;
  agent_message: RoleplayTurnMessage;
  mode?: RoleplayMode;
  fsm_state?: string | null;
};

export type RoleplayTurnPayload = {
  session_id: string;
  user_id?: string;
  utterance: string;
  advance_stage?: boolean;
  scaffolding_tier?: number;
};

export type RoleplayFeedback = {
  content?: string;
  grammar?: string;
  lexical?: string;
  fluency?: string;
  pronunciation?: string;
};

export type RoleplayTurnResponse = {
  session_id: string;
  scenario_slug: string;
  user_message: RoleplayTurnMessage;
  agent_message: RoleplayTurnMessage;
  turn_count: number;
  feedback?: RoleplayFeedback;
  coaching_payload?: Record<string, unknown>;
  mode?: string;
  fsm_state?: string | null;
  summary?: string;
  rag_citations?: Array<{ id?: string; score?: number; excerpt?: string }>;
};

export async function getRoleplayScenarios() {
  const res = await apisAi.get(`${roleplayPath}/scenarios`);
  return res;
}

export async function startRoleplaySession(payload: RoleplayStartPayload) {
  const res = await apisAi.post(`${roleplayPath}/start`, payload);
  return res;
}

export async function sendRoleplayTurn(payload: RoleplayTurnPayload) {
  const res = await apisAi.post(`${roleplayPath}/turn`, payload);
  return res;
}

export type RoleplayTurnWithSpeechPayload = {
  session_id: string;
  user_id?: string;
  text: string;
  errors?: Array<{ word: string; type: "missing" | "incorrect" }>;
  score?: number;
};

export type RoleplayTurnWithSpeechResponse = {
  session_id: string;
  scenario_slug: string;
  transcript?: string;
  user_message: RoleplayTurnMessage;
  agent_message: RoleplayTurnMessage;
  turn_count: number;
  feedback: RoleplayFeedback;
  pronunciation_score?: number | null;
  pronunciation_mode?: "acoustic" | "heuristic" | "none";
  content_score?: number | null;
  grammar_score?: number | null;
  fluency_score?: number | null;
  lexical_score?: number | null;
  off_topic?: boolean;
  overall_speaking_band?: number | null;
  score_provenance_sig?: string | null;
  metric_kind?: string;
};

export async function sendRoleplayTurnWithSpeech(payload: RoleplayTurnWithSpeechPayload) {
  const res = await apisAi.post<RoleplayTurnWithSpeechResponse>(
    `${roleplayPath}/turn-with-speech`,
    payload
  );
  return res;
}

const historyPath = "/speaking/roleplay/sessions";

type RoleplayAverages = {
  avgContentScore: number | null;
  avgGrammarScore: number | null;
  avgLexicalScore: number | null;
  avgFluencyScore: number | null;
};

type CoachingFeedback = Partial<Record<"content" | "grammar" | "lexical" | "fluency", string | null>>;

export type SavedRoleplayTurn = {
  turnIndex: number;
  speaker: "user" | "agent";
  text: string;
  createdAt: string;
  feedback?: CoachingFeedback | null;
  contentScore?: number | null;
  grammarScore?: number | null;
  lexicalScore?: number | null;
  fluencyScore?: number | null;
  offTopic?: boolean | null;
  scoreProvenanceSig?: string | null;
};

export type RoleplaySessionSync = {
  externalSessionId: string;
  scenarioSlug: string;
  scenarioTitle: string;
  turns: SavedRoleplayTurn[];
  expectedUserId?: string;
  mode?: RoleplayMode;
  summary?: string;
};

export type RoleplaySessionSummary = RoleplayAverages & Omit<RoleplaySessionSync, "turns" | "expectedUserId"> & {
  id: string;
  startedAt: string;
  updatedAt: string;
  completedAt: string | null;
  turnCount: number;
};

export type RoleplayReport = RoleplayAverages & {
  status: "active" | "completed";
  userTurnCount: number;
  agentTurnCount: number;
  offTopicCount: number;
  focusAreas: { criterion: string; note: string; count: number }[];
  metricKind?: string;
  countsTowardOfficialIeltsBand?: boolean;
  awardsXp?: boolean;
  provenanceStatus?: "ai_attested" | "client_submitted_unverified" | "no_scored_turns" | string;
  scoreNote: string;
};

export type RoleplaySessionDetail = RoleplaySessionSummary & {
  turns: SavedRoleplayTurn[];
  report: RoleplayReport;
};

export async function syncRoleplaySession(payload: RoleplaySessionSync) {
  return (await apisSpeaking.post<{ id: string }>(historyPath, payload)).data;
}

export async function listRoleplaySessions(limit = 20) {
  return (await apisSpeaking.get<RoleplaySessionSummary[]>(historyPath, { params: { limit } })).data;
}

export async function getRoleplaySession(id: string) {
  return (await apisSpeaking.get<RoleplaySessionDetail>(`${historyPath}/${encodeURIComponent(id)}`)).data;
}

export async function completeRoleplaySession(id: string) {
  return (await apisSpeaking.post<RoleplaySessionDetail>(`${historyPath}/${encodeURIComponent(id)}/complete`)).data;
}

export async function deleteRoleplaySession(id: string) {
  await apisSpeaking.delete(`${historyPath}/${encodeURIComponent(id)}`);
}

export async function sendRoleplayTurnAudio(params: {
  sessionId: string;
  userId?: string;
  audio: Blob | File;
}) {
  const { sessionId, userId, audio } = params;
  validateAudioBlob(audio);

  const formData = new FormData();
  formData.append("session_id", sessionId);
  if (userId !== undefined) formData.append("user_id", userId);

  const filename = audio instanceof File ? audio.name : `speaking-${Date.now()}.wav`;
  formData.append("audio", audio, filename);

  const res = await apisAi.post<RoleplayTurnWithSpeechResponse>(
    `${roleplayPath}/turn-audio`,
    formData,
    {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    }
  );
  return res;
}
