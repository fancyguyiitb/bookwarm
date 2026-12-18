import { createGeminiProvider } from './gemini.provider.js';

export { AI_FAILURES, AiProviderError } from './ai-errors.js';

/**
 * Every provider has this shape, so the summary service never depends on one in particular:
 *
 *   {
 *     name: 'gemini',
 *     model: 'gemini-3.5-flash-lite',
 *     // Resolves once the provider has accepted the request, to the generated text in pieces,
 *     // as they arrive. Rejects, or throws while iterating, with an AiProviderError.
 *     streamText({ system, prompt, maxOutputTokens, signal }): Promise<AsyncIterable<string>>
 *   }
 *
 * Aborting `signal` cancels the request upstream, at any point.
 */

const FACTORIES = { gemini: createGeminiProvider };

/** Returns the configured provider, or null when no API key is set and summaries are off. */
export function createAiProvider({ provider, apiKey, model }) {
  if (!apiKey) return null;
  const create = FACTORIES[provider];
  if (!create) throw new Error(`Unknown AI provider: ${provider}`);
  return create({ apiKey, model });
}
