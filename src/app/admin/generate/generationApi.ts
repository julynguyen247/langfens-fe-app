import { apisExam, apisGeneration } from "@/utils/api.customize";
import { getToken } from "@/utils/cookie";
import type {
  ArtifactSource,
  ExamReviewStatus,
  GenerationConfig,
  ImportedExam,
  GenerationEvidence,
  GenerationProgress,
  GenerationRequest,
  GenerationResult,
  GenerationRun,
} from "./types";

function unwrap<T>(res: { data?: { data?: T } | T }): T {
  if (res.data && typeof res.data === "object" && "data" in res.data && res.data.data !== undefined) {
    return res.data.data as T;
  }
  return res.data as T;
}

/**
 * Fetch generation config (supported domains, default options, model allowlist).
 */
export async function getGenerationConfig(): Promise<GenerationConfig> {
  const res = await apisGeneration.get<GenerationConfig>("/config");
  return unwrap<GenerationConfig>(res);
}

export async function getGenerationEvidence(): Promise<GenerationEvidence> {
  return unwrap<GenerationEvidence>(await apisGeneration.get<{ data: GenerationEvidence }>("/evidence"));
}

/**
 * List historical/recent generation runs.
 */
export async function listGenerationRuns(): Promise<GenerationRun[]> {
  const res = await apisGeneration.get<{ data: GenerationRun[] }>("/jobs");
  const data = unwrap<GenerationRun[]>(res);
  return Array.isArray(data) ? data : [];
}

/**
 * Get details of a single generation run.
 */
export async function getGenerationRun(runId: string): Promise<GenerationRun> {
  const res = await apisGeneration.get<{ data: GenerationRun }>(`/jobs/${runId}`);
  return unwrap<GenerationRun>(res);
}

/**
 * Start a new native IELTS generation job.
 */
export async function startGenerationRun(request: GenerationRequest): Promise<GenerationRun> {
  const res = await apisGeneration.post<{ data: GenerationRun }>("/jobs", request);
  return unwrap<GenerationRun>(res);
}

/**
 * Request cancellation of an active generation run.
 */
export async function cancelGenerationRun(runId: string): Promise<{ success: boolean; message: string }> {
  const res = await apisGeneration.post<{ success: boolean; message: string }>(`/jobs/${runId}/cancel`);
  return res.data;
}

/**
 * Fetch the verified generation result (student preview, admin inspection, gate outcomes).
 */
export async function getGenerationResult(runId: string): Promise<GenerationResult> {
  const res = await apisGeneration.get<{ data: GenerationResult }>(`/jobs/${runId}/result`);
  return unwrap<GenerationResult>(res);
}

export async function getGenerationArtifact(runId: string): Promise<Blob> {
  const res = await apisGeneration.get<Blob>(`/jobs/${runId}/artifact`, { responseType: "blob" });
  return res.data;
}

export async function importDraft(source: ArtifactSource): Promise<{ exam: ImportedExam; alreadyImported: boolean; importedRevisionSha256?: string | null }> {
  const jobId = encodeURIComponent(source.jobId);
  let artifact: unknown;
  let artifactSha256 = source.artifactSha256;
  if (source.kind === "evidence") {
    const { data: verified } = await apisGeneration.get<{ data: {
      artifact: unknown; artifactSha256: string; domain: ArtifactSource["domain"]; jobId: string;
    } }>(`/evidence/${jobId}/artifact`).then(res => res.data);
    if (verified.jobId !== source.jobId || verified.domain !== source.domain
      || (artifactSha256 && verified.artifactSha256 !== artifactSha256)) {
      throw new Error("The verified artifact does not match the selected evidence.");
    }
    artifact = verified.artifact;
    artifactSha256 = verified.artifactSha256;
  } else {
    artifact = (await apisGeneration.get<unknown>(`/jobs/${jobId}/artifact`)).data;
  }

  const res = await apisExam.post<{ exam: ImportedExam; alreadyImported: boolean; importedRevisionSha256?: string | null }>("/admin/exam/import-draft", {
    artifact, artifactSha256, domain: source.domain, sourceRunId: source.jobId,
  });
  return res.data;
}

export async function getExamReview(examId: string): Promise<ExamReviewStatus> {
  const res = await apisExam.get<ExamReviewStatus>(`/admin/exam/${examId}/review-status`);
  return res.data;
}

export async function approveExamRevision(examId: string, expectedRevisionSha256: string): Promise<ExamReviewStatus> {
  const res = await apisExam.post<ExamReviewStatus>(`/admin/exam/${examId}/approve`, { expectedRevisionSha256 });
  return res.data;
}

export async function publishExam(exam: ImportedExam): Promise<void> {
  const { id, title, descriptionMd, category, level, durationMin, imageUrl } = exam;
  await apisExam.put(`/admin/exam/update/${id}`, {
    title, descriptionMd, category, level, durationMin, imageUrl, status: "PUBLISHED",
  });
}

/**
 * Subscribe to live SSE progress events using fetch streaming with Bearer auth support.
 */
export function subscribeGenerationProgress(
  runId: string,
  onProgress: (progress: GenerationProgress) => void,
  onError?: (err: Error) => void
): () => void {
  const controller = new AbortController();
  const token = getToken();
  const base = apisGeneration.defaults.baseURL || "/api-generation";
  const url = `${base}/jobs/${runId}/events`;

  let active = true;
  let settled = false;

  const startStream = async () => {
    try {
      const headers: Record<string, string> = {
        Accept: "text/event-stream",
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const response = await fetch(url, {
        method: "GET",
        headers,
        signal: controller.signal,
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error(`SSE stream connection failed: HTTP ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error("No readable response body");

      const decoder = new TextDecoder();
      let buffer = "";

      while (active) {
        const { done, value } = await reader.read();
        if (done) {
          if (active && !settled) throw new Error("Generation progress stream disconnected.");
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() || "";

        for (const block of lines) {
          const trimmed = block.trim();
          if (!trimmed) continue;

          for (const line of trimmed.split("\n")) {
            if (line.startsWith("data:")) {
              const jsonStr = line.slice(5).trim();
              if (jsonStr) {
                try {
                  const data: GenerationProgress = JSON.parse(jsonStr);
                  settled = data.status !== "running" && data.status !== "queued";
                  if (active) onProgress(data);
                } catch {
                  // ignore non-json ping/comment
                }
              }
            }
          }
        }
      }
    } catch (err: unknown) {
      if (!active || (err instanceof Error && err.name === "AbortError")) return;
      if (onError && err instanceof Error) onError(err);
    }
  };

  void startStream();

  return () => {
    active = false;
    controller.abort();
  };
}
