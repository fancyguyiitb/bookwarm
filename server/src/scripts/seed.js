import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { loadEnv } from '../config/env.js';
import { ensureIndexes } from '../models/index.js';
import { seedBooks, seedNotes } from '../services/seed.service.js';
import { logger } from '../utils/logger.js';

try {
  const env = loadEnv();
  await connectDatabase(env.mongoUri);
  // The unique indexes must exist first, because they are what prevents duplicates.
  await ensureIndexes();
  const books = await seedBooks({ videoUrl: env.sampleVideoUrl });
  const notes = await seedNotes();
  logger.info({ books, notes }, 'Seeding complete');
} catch (err) {
  logger.fatal({ err }, 'Seeding failed');
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
