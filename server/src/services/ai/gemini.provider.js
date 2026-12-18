import { AI_FAILURES, AiProviderError } from './ai-errors.js';
import { readSseEvents } from './sse-parser.js';

const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';

// Reasons a generation can end with a usable answer. Anything else is a refusal.
const COMPLETED = new Set(['STOP', 'MAX_TOKENS']);

function failureForStatus(status) {
  if (status === 429) return AI_FAILURES.RATE_LIMITED;
  if (status >= 500) return AI_FAILURES.UNAVAILABLE;
  // 400 (including an invalid key), 401, 403 and 404 (unknown model).
  return AI_FAILURES.REJECTED;
}

/** Only Google's status name is kept, such as RESOURCE_EXHAUSTED: the message can echo input. */
async function readProviderStatus(response) {
  try {
    const body = await response.json();
    return typeof body?.error?.status === 'string' ? body.error.status : undefined;
  } catch {
    return undefined;
  }
}

function abortedError(cause) {
  return new AiProviderError(AI_FAILURES.ABORTED, 'The request was cancelled', { cause });
}

/** The text of one streamed GenerateContentResponse, leaving out any thought summaries. */
function readChunk(payload) {
  if (payload?.promptFeedback?.blockReason) {
    throw new AiProviderError(AI_FAILURES.BLOCKED, 'The provider declined the prompt', {
      providerStatus: payload.promptFeedback.blockReason,
    });
  }
  const candidate = payload?.candidates?.[0];
  const parts = candidate?.content?.parts ?? [];
  const text = parts
    .filter((part) => !part.thought && typeof part.text === 'string')
    .map((part) => part.text)
    .join('');
  const reason = candidate?.finishReason;
  return {
    text,
    finished: Boolean(reason),
    refused: Boolean(reason) && !COMPLETED.has(reason),
    reason,
  };
}

async function* readText(body, signal) {
  try {
    for await (const { data } of readSseEvents(body)) {
      let payload;
      try {
        payload = JSON.parse(data);
      } catch {
        throw new AiProviderError(AI_FAILURES.BAD_RESPONSE, 'The provider sent malformed data');
      }
      const { text, refused, reason } = readChunk(payload);
      if (text) yield text;
      if (refused) {
        throw new AiProviderError(AI_FAILURES.BLOCKED, 'The provider stopped the answer', {
          providerStatus: reason,
        });
      }
    }
  } catch (error) {
    if (error instanceof AiProviderError) throw error;
    if (signal?.aborted) throw abortedError(error);
    throw new AiProviderError(AI_FAILURES.UNAVAILABLE, 'The provider connection failed', {
      cause: error,
    });
  }
}

/** Google Gemini, through the streaming REST endpoint. `fetch` can be replaced in tests. */
export function createGeminiProvider({
  apiKey,
  model,
  fetch = globalThis.fetch,
  baseUrl = BASE_URL,
}) {
  return {
    name: 'gemini',
    model,
    async streamText({ system, prompt, maxOutputTokens, signal }) {
      const url = `${baseUrl}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;
      let response;
      try {
        response = await fetch(url, {
          method: 'POST',
          signal,
          // A header rather than the query string, so the key never appears in a logged URL.
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify({
            // Kept apart from the notes, which go in the user turn.
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            // Newer models ignore temperature; older ones use it to stay close to the notes.
            generationConfig: { maxOutputTokens, temperature: 0.2, candidateCount: 1 },
          }),
        });
      } catch (error) {
        if (signal?.aborted) throw abortedError(error);
        throw new AiProviderError(AI_FAILURES.UNAVAILABLE, 'The provider could not be reached', {
          cause: error,
        });
      }

      if (!response.ok) {
        const providerStatus = await readProviderStatus(response);
        throw new AiProviderError(
          failureForStatus(response.status),
          `The provider answered ${response.status}`,
          { status: response.status, providerStatus },
        );
      }
      if (!response.body) {
        throw new AiProviderError(AI_FAILURES.BAD_RESPONSE, 'The provider sent no body');
      }
      return readText(response.body, signal);
    },
  };
}
