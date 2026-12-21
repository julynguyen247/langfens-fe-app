# Offline Reading renderer / .NET contract regression

```sh
GENERATION_HARNESS_OFFLINE=1 npm run test:reading-contract
# Production snapshot sanitizer + actual renderer/AnswerValidator/graders:
GENERATION_HARNESS_OFFLINE=1 LANGFENS_STUDENT_PAPER=1 npm run test:reading-contract
# Consume the retained, validated harness export rather than reconstruct its fixture:
GENERATION_HARNESS_OFFLINE=1 LANGFENS_STUDENT_PAPER=1 \
  LANGFENS_CANONICAL_EXAM="$PWD/../Project_Langfens_Microservice/services/generation-harness/.generation/fixtures/exports/canonical13/private/canonical-exam.json" \
  npm run test:reading-contract
```

Prerequisites: Node.js 24 (fixture imports TypeScript), .NET 10 SDK, installed frontend dependencies, cached NuGet packages, and the backend checkout adjacent at `../Project_Langfens_Microservice` (override with `LANGFENS_BACKEND_ROOT`). Global setup builds the actual `services/generation-harness/test/dotnet-contract/GraderFixture.csproj` with `--no-restore`. If assets are missing, it restores from cached packages with a local NuGet.Config containing **no package sources**, then rebuilds. All outputs/intermediates/config stay in the frontend's ignored `node_modules/.cache/langfens-reading-contract`; backend source/outputs remain untouched. No service/DB is started, and no HTTP/provider calls occur. Missing SDK/packages or adapter mode is a failure, never a skipped parity check.

The test loads `canonicalPilot()` from the backend's `.generation/fixtures/canonical-v1.mjs`, renders all 13 questions in the real `QuestionPanel`/`QuestionRenderer`, and clicks/types the controls. Only HTTP transport and unrelated bookmark/feedback widgets are replaced. The real session, debounce, payload builder, service and save queue execute. Assertions cover:

- TFNG and single-MCQ UUID selections; completion JSON keys [6]–[9] remain unchanged.
- Debounced autosave, correct and wrong answers in every pilot family, explicit completion clear, server-only restore, newer local-draft clear, final flush before body-less submit, submit deduplication, final-save failure/draft retention/retry.
- Actual production `AnswerValidator` and graders through stdin/stdout: 13/13 correct, 10/13 with one wrong per family, 12/13 after clear; zero/full multi-blank scoring with numeric non-contiguous keys [3], [5], [10], accents/case/whitespace, written numbers, regex anchors and accepted alternatives. No JavaScript grader substitute.

The pilot's question/option UUIDs are preserved. Its synthetic section label `s1` is explicitly adapted to the .NET adapter's section UUID for wire assertions; this is not an importer or production identity repair.

## Privacy evidence boundary

Default mode uses an **explicit keyless fixture adaptation**, not a backend sanitizer. It removes private question fields and option correctness before rendering; private keys are supplied only to the independent .NET grader. This proves these controls work without private keys and do not show explanations/correct answers during an active attempt. **It does not prove actual HTTP payload privacy.**

`LANGFENS_STUDENT_PAPER=1` replaces that adaptation with the backend's `--student-paper` adapter (canonical JSON -> actual protobuf -> production `GrpcSnapshotSanitizer` -> protobuf JSON), including repeated `completionAccepts` normalization. It fails if accepted values, correct flags or explanations remain. That additionally tests the production sanitizer in isolation, still **not** the actual authenticated HTTP endpoint, authorization, snapshot sourcing, or deployed payload. The integrated backend adapter is available. Authenticated endpoint authorization/privacy is covered separately by backend TestServer regressions; deployed payloads remain unverified.
