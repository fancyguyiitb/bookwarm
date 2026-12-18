import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const SERVER_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const ENVIRONMENTS = ['development', 'test', 'production'];
const DEV_CLIENT_ORIGIN = 'http://localhost:5173';
const DEFAULT_SAMPLE_VIDEO_URL = 'https://www.w3schools.com/html/mov_bbb.mp4';
// The model each provider uses when AI_MODEL is not set.
const DEFAULT_AI_MODELS = { gemini: 'gemini-3.5-flash-lite' };
const AI_PROVIDERS = Object.keys(DEFAULT_AI_MODELS);
const DEFAULT_AI_TIMEOUT_MS = 30_000;
// The browser gives up on a summary after 60 seconds (client/src/services/summaries.js). A
// server limit past that would let the reader leave first, and a timeout would then count.
const MAX_AI_TIMEOUT_MS = 50_000;

function isOrigin(value) {
  return URL.canParse(value) && new URL(value).origin === value;
}

/** Validates raw environment variables, reporting every problem at once. */
export function parseEnv(source) {
  // An unset NODE_ENV gets the strictest rules rather than the most permissive.
  const nodeEnv = source.NODE_ENV || 'production';
  const isProduction = nodeEnv === 'production';
  const port = Number(source.PORT || 4000);
  const clientOrigin = source.CLIENT_ORIGIN || (isProduction ? undefined : DEV_CLIENT_ORIGIN);
  const mongoUri = source.MONGODB_URI;
  const sampleVideoUrl = source.SAMPLE_VIDEO_URL || DEFAULT_SAMPLE_VIDEO_URL;
  // How many proxies in front of the API to trust for the client's address. 0 means none.
  const trustProxy = Number(source.TRUST_PROXY || 0);
  const aiProvider = source.AI_PROVIDER || 'gemini';
  const aiApiKey = source.AI_API_KEY?.trim() || null;
  const aiModel = source.AI_MODEL?.trim() || DEFAULT_AI_MODELS[aiProvider];
  const aiTimeoutMs = Number(source.AI_TIMEOUT_MS || DEFAULT_AI_TIMEOUT_MS);
  // A testing aid: on by default in development only, and never allowed in production.
  const usageResetSetting = source.AI_USAGE_RESET || (nodeEnv === 'development' ? 'true' : 'false');
  const aiUsageReset = usageResetSetting === 'true';

  const problems = [];
  if (!ENVIRONMENTS.includes(nodeEnv)) {
    problems.push(`NODE_ENV must be one of: ${ENVIRONMENTS.join(', ')}`);
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    problems.push('PORT must be an integer between 1 and 65535');
  }
  if (!clientOrigin) {
    problems.push('CLIENT_ORIGIN is required in production');
  } else if (!isOrigin(clientOrigin)) {
    problems.push('CLIENT_ORIGIN must be a bare origin such as https://example.com');
  }
  if (!mongoUri) {
    problems.push('MONGODB_URI is required');
  } else if (!/^mongodb(\+srv)?:\/\//.test(mongoUri)) {
    // The value is left out of the message because it may contain credentials.
    problems.push('MONGODB_URI must start with mongodb:// or mongodb+srv://');
  }
  if (!/^https?:\/\//.test(sampleVideoUrl) || !URL.canParse(sampleVideoUrl)) {
    problems.push('SAMPLE_VIDEO_URL must be an http or https URL');
  }

  if (!Number.isInteger(trustProxy) || trustProxy < 0 || trustProxy > 10) {
    problems.push('TRUST_PROXY must be the number of proxies in front of the API, from 0 to 10');
  }
  if (!AI_PROVIDERS.includes(aiProvider)) {
    problems.push(`AI_PROVIDER must be one of: ${AI_PROVIDERS.join(', ')}`);
  }
  if (aiModel && !/^[\w.-]+$/.test(aiModel)) {
    problems.push('AI_MODEL must be a model ID such as gemini-3.5-flash-lite');
  }
  if (!['true', 'false'].includes(usageResetSetting)) {
    problems.push('AI_USAGE_RESET must be true or false');
  } else if (aiUsageReset && isProduction) {
    problems.push('AI_USAGE_RESET cannot be enabled in production');
  }
  if (!Number.isInteger(aiTimeoutMs) || aiTimeoutMs < 1000 || aiTimeoutMs > MAX_AI_TIMEOUT_MS) {
    problems.push(
      `AI_TIMEOUT_MS must be a whole number of milliseconds from 1000 to ${MAX_AI_TIMEOUT_MS}`,
    );
  }

  if (problems.length > 0) {
    throw new Error(`Invalid environment configuration:\n  - ${problems.join('\n  - ')}`);
  }

  // Without a key, summaries are switched off and everything else works.
  const ai = Object.freeze({
    provider: aiProvider,
    apiKey: aiApiKey,
    model: aiModel,
    timeoutMs: aiTimeoutMs,
    usageReset: aiUsageReset,
  });
  return Object.freeze({ nodeEnv, port, clientOrigin, mongoUri, sampleVideoUrl, trustProxy, ai });
}

/**
 * Loads .env, then validates the result. NODE_ENV may itself come from .env, and
 * selects an optional .env.<NODE_ENV> file whose values take priority over .env.
 * Variables already set in the process always win.
 */
export function loadEnv({ directory = SERVER_ROOT, processEnv = process.env } = {}) {
  const basePath = join(directory, '.env');
  const base = dotenv.config({ path: basePath, processEnv: {}, quiet: true }).parsed ?? {};
  const nodeEnv = processEnv.NODE_ENV || base.NODE_ENV || 'production';

  // Set explicitly so that Express and other libraries see the same environment.
  processEnv.NODE_ENV = nodeEnv;
  dotenv.config({ path: [join(directory, `.env.${nodeEnv}`), basePath], processEnv, quiet: true });
  return parseEnv(processEnv);
}
