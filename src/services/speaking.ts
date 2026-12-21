import { apisSpeaking } from "../utils/api.customize";
import { validateAudioBlob, webmToWavFile } from "../utils/audio";

export type SpeakingAccent = "us" | "uk" | "au";

export type SpeakingAsyncJobAccepted = {
  jobId: string;
  status: "queued" | "processing" | "completed" | "failed";
  pollUrl: string;
  createdAt: string;
};

export type SpeakingJobDetail = {
  id: string;
  examId?: string | null;
  submissionId?: string | null;
  pronunciationAnalysisId?: string | null;
  mode: string;
  accent: string;
  status: "queued" | "processing" | "completed" | "failed";
  error?: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt?: string | null;
  result?: {
    id?: string | null;
    ob?: number;
    overallBand?: number;
    res?: {
      response?: {
        ob?: number;
        overallBand?: number;
        fluencyAndCoherence?: number;
        lexicalResource?: number;
        grammaticalRangeAndAccuracy?: number;
        pronunciation?: number;
        suggestions?: string[];
        improvedAnswer?: string;
        wordCount?: number;
      };
      compact?: {
        ob?: number;
      };
      model?: string;
      modelProvider?: string;
    } | null;
    pronunciationAnalysisId?: string | null;
    pronunciationStatus?: string | null;
    transcript?: string | null;
    pronunciation?: unknown;
  } | null;
};

export function extractSpeakingJobOverallBand(
  job: SpeakingJobDetail | null | undefined
): number | null {
  const candidates = [
    job?.result?.res?.response?.ob,
    job?.result?.res?.response?.overallBand,
    job?.result?.res?.compact?.ob,
    job?.result?.overallBand,
    job?.result?.ob,
  ];
  for (const val of candidates) {
    if (typeof val === "number" && Number.isFinite(val)) return val;
  }
  return null;
}

export function extractSpeakingJobSubmissionId(
  job: SpeakingJobDetail | null | undefined
): string | null {
  const raw = job?.submissionId ?? job?.result?.id ?? null;
  return typeof raw === "string" && raw.trim() ? raw.trim() : null;
}

export type SpeakingJobSummary = {
  id: string;
  examId?: string | null;
  submissionId?: string | null;
  pronunciationAnalysisId?: string | null;
  status: "queued" | "processing" | "completed" | "failed";
  error?: string | null;
  createdAt: string;
  completedAt?: string | null;
};

export async function audioSubmitFromUrl(mediaBlobUrl: string) {
  const file = await webmToWavFile(mediaBlobUrl);

  const form = new FormData();
  form.append("request", file);

  const resp = await apisSpeaking.post("/speaking/transcript", form, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
    transformRequest: (data) => data,
  });

  return resp;
}

export async function getSpeakingExams() {
  const res = await apisSpeaking.get("/speaking/exams");
  return res;
}

export async function startSpeakingExam(examId: string) {
  const res = await apisSpeaking.post(`/speaking/start/${examId}`);
  return res;
}

export async function getSpeakingExamsById(examId: string) {
  const res = await apisSpeaking.get(`/speaking/exams/${examId}`);
  return res;
}

export async function gradeSpeaking(params: {
  examId: string;
  timeSpentSeconds: number;
  speech: Blob | File;
}) {
  const { examId, timeSpentSeconds, speech } = params;
  validateAudioBlob(speech);

  const formData = new FormData();
  formData.append("examId", examId);
  formData.append("timeSpentSeconds", String(timeSpentSeconds));

  const filename =
    speech instanceof File ? speech.name : "speaking-recording.wav";

  formData.append("speech", speech, filename);

  const res = await apisSpeaking.post("/speaking/grade", formData, {
    headers: {
      "Content-Type": undefined,
    },
    withCredentials: true,
  });

  return res;
}

export async function gradeSpeakingAsync(params: {
  examId?: string;
  timeSpentSeconds: number;
  speech: Blob | File;
  accent?: SpeakingAccent;
  signal?: AbortSignal;
}): Promise<SpeakingAsyncJobAccepted> {
  const { examId, timeSpentSeconds, speech, accent = "us", signal } = params;
  validateAudioBlob(speech);

  const formData = new FormData();
  if (examId) {
    formData.append("examId", examId);
  }
  formData.append("timeSpentSeconds", String(timeSpentSeconds));
  formData.append("accent", accent);

  const filename =
    speech instanceof File ? speech.name : "speaking-recording.wav";
  formData.append("speech", speech, filename);

  const res = await apisSpeaking.post<SpeakingAsyncJobAccepted>(
    "/speaking/grade/async",
    formData,
    {
      headers: {
        "Content-Type": undefined,
      },
      timeout: 60_000,
      withCredentials: true,
      signal,
    }
  );
  return res.data;
}

export async function getSpeakingJob(
  jobId: string,
  signal?: AbortSignal
): Promise<SpeakingJobDetail> {
  const res = await apisSpeaking.get<SpeakingJobDetail>(
    `/speaking/jobs/${encodeURIComponent(jobId)}`,
    { signal }
  );
  return res.data;
}

export async function listSpeakingJobs(
  signal?: AbortSignal
): Promise<SpeakingJobSummary[]> {
  const res = await apisSpeaking.get<
    { data?: SpeakingJobSummary[] } | SpeakingJobSummary[]
  >("/speaking/jobs", { signal });
  if (Array.isArray(res.data)) return res.data;
  return Array.isArray(res.data?.data) ? res.data.data : [];
}

export async function uploadFile(params: { file: Blob | File }) {
  const { file } = params;
  validateAudioBlob(file);
  const filename = file instanceof File ? file.name : "speaking-recording.wav";
  const formData = new FormData();
  formData.append("file", file, filename);
  const res = await apisSpeaking.post("/upload/audio", formData, {
    headers: {
      "Content-Type": undefined,
    },
    withCredentials: true,
  });
  return res;
}

export async function getSpeakingHistory() {
  const res = await apisSpeaking.get("/speaking/history");
  return res;
}

export async function getSpeakingHistoryById(submissionId: string) {
  const res = await apisSpeaking.get(`/speaking/history/${submissionId}`);
  return res;
}
