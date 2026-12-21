export type RagDomain =
  | "writing"
  | "reading"
  | "listening"
  | "speaking"
  | "grammar";

export interface Evidence {
  id: string;
  text: string;
  source: string;
  relevance: number;
}

export interface CriterionScore {
  name: string;
  band: number;
  comment: string;
  evidence_ids?: string[];
}

export interface Suggestion {
  text: string;
  target: string;
}

export interface RagFeedbackEnvelope {
  item_id: string;
  domain: RagDomain;
  overall_band?: number | null;
  criteria: CriterionScore[];
  evidence: Evidence[];
  citations?: Evidence[];
  suggestions: Suggestion[];
  evidence_status?: "grounded" | "insufficient_evidence" | "kb_unavailable" | string | null;
  provenance_json?: string | null;
  raw_llm_json?: string;
}
