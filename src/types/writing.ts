import type { Evidence } from './rag';

export interface SentenceComparison {
  original: string;
  improved: string;
  explanation: string;
  category: 'vocabulary' | 'grammar' | 'coherence' | 'structure';
  severity?: 'low' | 'medium' | 'high';
}

export interface ReferenceEssay {
  id: string;
  text: string;
  band: number;
  similarity_score: number;
}

export interface AiCompareResponse {
  overall_analysis: string;
  vocabulary_feedback: string;
  grammar_feedback: string;
  task_response_feedback: string;
  coherence_feedback: string;
  step_up_band: number;
  target_band: number;
  student_band: number;
  step_up_analysis: string;
  target_analysis: string;
  key_improvements: string[];
  sentence_comparisons: SentenceComparison[];
  references: ReferenceEssay[];
  no_references_found?: boolean;
}

export interface GrammarExplainResponse {
  explanation: string;
  rule_description: string;
  correct_form: string;
  examples: string[];
  category: 'tense' | 'subject-verb' | 'word-order' | 'article' | 'preposition' | 'pronoun' | 'collocation' | 'other';
  citations?: Evidence[];
  evidence_status?: 'grounded' | 'insufficient_evidence' | 'kb_unavailable';
}

export interface GrammarDetectedEdit {
  error_text: string;
  context: string;
  correct_form: string;
  edit_id?: string;
  span_start?: number | null;
  span_end?: number | null;
}

export interface GrammarDetectResponse {
  errors: GrammarDetectedEdit[];
}

export interface GrammarBatchItemResult {
  edit_id: string;
  error_text: string;
  status: 'ok' | 'failed';
  result: GrammarExplainResponse | null;
  error: string | null;
}

export interface GrammarBatchExplainResponse {
  results: GrammarExplainResponse[];
  failed_count: number;
  total_count: number;
  items?: GrammarBatchItemResult[];
}