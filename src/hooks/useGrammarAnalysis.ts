import { useCallback, useEffect, useMemo, useState } from 'react';
import { apisAi } from '@/utils/api.customize';
import type {
  GrammarBatchExplainResponse,
  GrammarDetectedEdit,
  GrammarDetectResponse,
  GrammarExplainResponse,
} from '@/types/writing';

export interface GrammarAnalysisRow {
  key: string;
  errorText: string;
  explanation: GrammarExplainResponse | null;
  edit?: GrammarDetectedEdit;
}

type CategoryCounts = Partial<Record<GrammarExplainResponse['category'], number>>;

type CompletedAnalysis = {
  phase: 'done';
  rows: readonly GrammarAnalysisRow[];
  categoryCounts: Readonly<CategoryCounts>;
  failedCount: number;
};

export type GrammarAnalysisState =
  | { phase: 'idle' | 'detecting' | 'explaining' | 'error' }
  | CompletedAnalysis;

interface GrammarDetectRequest {
  essay: string;
  task?: string;
  max_errors: number;
}

interface AnalysisRun {
  request: GrammarDetectRequest;
  revision: number;
}

const IDLE = { phase: 'idle' } as const;
const DETECTING = { phase: 'detecting' } as const;
const EXPLAINING = { phase: 'explaining' } as const;
const FAILED = { phase: 'error' } as const;
const CLEAN: CompletedAnalysis = {
  phase: 'done',
  rows: [],
  categoryCounts: {},
  failedCount: 0,
};

function indexUnique<T>(values: readonly T[], keyFor: (value: T) => string | undefined) {
  const byKey = new Map<string, T | null>();
  for (const value of values) {
    const key = keyFor(value);
    if (typeof key === 'string' && key.length > 0) {
      byKey.set(key, byKey.has(key) ? null : value);
    }
  }
  return byKey;
}

function isExplanation(
  result: GrammarExplainResponse | null | undefined,
): result is GrammarExplainResponse {
  return typeof result?.explanation === 'string'
    && typeof result.rule_description === 'string'
    && typeof result.correct_form === 'string'
    && typeof result.category === 'string'
    && Array.isArray(result.examples)
    && result.examples.every((example) => typeof example === 'string');
}

function alignBatch(
  edits: readonly GrammarDetectedEdit[],
  batch: GrammarBatchExplainResponse,
): GrammarAnalysisRow[] {
  if (!batch || typeof batch !== 'object') throw new Error('Invalid grammar batch response');

  const editsById = indexUnique(edits, (edit) => edit.edit_id);
  let matchResult: (
    edit: GrammarDetectedEdit,
    index: number,
    editId?: string,
  ) => GrammarExplainResponse | null | undefined;

  if ('items' in batch) {
    if (!Array.isArray(batch.items)) throw new Error('Invalid grammar batch items');
    const itemsById = indexUnique(batch.items, (item) => item?.edit_id);
    matchResult = (_edit, _index, editId) => {
      const item = editId ? itemsById.get(editId) : null;
      return item?.status === 'ok' ? item.result : null;
    };
  } else {
    if (!Array.isArray(batch.results)) throw new Error('Invalid legacy grammar batch results');
    const { results, failed_count, total_count } = batch;
    if (failed_count === 0 && total_count === edits.length && results.length === edits.length) {
      // The legacy server preserves request order only when no entries were compacted out.
      matchResult = (_edit, index) => results[index];
    } else {
      const editsByCorrection = indexUnique(edits, (edit) => edit.correct_form);
      const resultsByCorrection = indexUnique(results, (result) => result?.correct_form);
      matchResult = ({ correct_form }) =>
        editsByCorrection.get(correct_form) ? resultsByCorrection.get(correct_form) : null;
    }
  }

  return edits.map((edit, index) => {
    const id = edit.edit_id && editsById.get(edit.edit_id) ? edit.edit_id : undefined;
    const result = matchResult(edit, index, id);
    return {
      key: id ? `edit:${id}` : `position:${index}`,
      errorText: edit.error_text,
      explanation: isExplanation(result) ? result : null,
      edit,
    };
  });
}

async function analyzeGrammar(
  request: GrammarDetectRequest,
  signal: AbortSignal,
  onExplaining: () => void,
): Promise<CompletedAnalysis> {
  const { data: detection } = await apisAi.post<GrammarDetectResponse>(
    '/v1/grammar/detect', request, { signal },
  );
  const edits = detection?.errors;
  if (!Array.isArray(edits) || !edits.every((edit) =>
    typeof edit?.error_text === 'string'
    && typeof edit.context === 'string'
    && typeof edit.correct_form === 'string'
  )) {
    throw new Error('Invalid grammar detection response');
  }
  if (edits.length === 0) return CLEAN;

  signal.throwIfAborted();
  onExplaining();
  const { data: batch } = await apisAi.post<GrammarBatchExplainResponse>(
    '/v1/grammar/batch-explain',
    { errors: edits, max_concurrent: 8 },
    { signal },
  );
  const rows = alignBatch(edits, batch);
  const categoryCounts: CategoryCounts = Object.create(null);
  let failedCount = 0;
  for (const { explanation } of rows) {
    if (explanation) {
      const { category } = explanation;
      categoryCounts[category] = (categoryCounts[category] ?? 0) + 1;
    } else {
      failedCount += 1;
    }
  }
  return { phase: 'done', rows, categoryCounts, failedCount };
}

export function useGrammarAnalysis(
  essay: string,
  enabled: boolean,
  taskContext?: string,
  maxErrors = 20,
) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ run: AnalysisRun; analysis: GrammarAnalysisState } | null>(null);
  const run = useMemo(() => ({
    request: { essay, task: taskContext, max_errors: maxErrors },
    revision,
  }), [essay, taskContext, maxErrors, revision]);
  const active = enabled && essay.trim().length > 0;
  const current = result?.run === run ? result.analysis : null;
  const completed = current?.phase === 'done';

  useEffect(() => {
    if (!active || completed) return;
    const controller = new AbortController();
    const { signal } = controller;
    const update = (analysis: GrammarAnalysisState) => {
      if (!signal.aborted) setResult({ run, analysis });
    };

    update(DETECTING);
    void analyzeGrammar(run.request, signal, () => update(EXPLAINING)).then(
      (analysis) => update(analysis),
      () => update(FAILED),
    );
    return () => controller.abort();
  }, [active, completed, run]);

  const refetch = useCallback(() => setRevision((value) => value + 1), []);
  return { analysis: active ? current ?? DETECTING : IDLE, refetch };
}
