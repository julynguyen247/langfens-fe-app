export const STRICT_JSON_INSTRUCTION = `Output ONLY a single JSON array. No prose, no markdown fences, no explanation. Each item is a complete question payload with this exact shape:
{
  "type": "<QUESTION_TYPE>",
  "skill": "READING|LISTENING|SPEAKING|WRITING",
  "difficulty": 1-5,
  "promptMd": "string",
  "explanationMd": "string (optional)",
  "options": [ ... ] or
  "matchPairs": { ... } or
  "blankAcceptTexts": { ... } or
  "orderCorrects": [ ... ] or
  "shortAnswerAcceptTexts": [ ... ]
}

If the JSON cannot be produced, output {"error": "reason"} instead.`;