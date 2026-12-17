import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const SERVER_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const ENVIRONMENTS = ['development', 'test', 'production'];
const DEV_CLIENT_ORIGIN = 'http://localhost:5173';
const DEFAULT_SAMPLE_VIDEO_URL =
  'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4';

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

  if (problems.length > 0) {
    throw new Error(`Invalid environment configuration:\n  - ${problems.join('\n  - ')}`);
  }

  return Object.freeze({ nodeEnv, port, clientOrigin, mongoUri, sampleVideoUrl });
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
