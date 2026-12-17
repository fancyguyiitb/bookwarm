import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, inject } from 'vitest';
import { connectDatabase, disconnectDatabase } from '../../src/config/database.js';
import { ensureIndexes } from '../../src/models/index.js';

/** Returns a connection string for a new, uniquely named database on the test server. */
export function createTestDatabaseUri() {
  const uri = new URL(inject('mongoUri'));
  uri.pathname = `/test-${randomUUID()}`;
  return uri.href;
}

/** Gives the calling test file its own indexed database, emptied after every test. */
export function useTestDatabase() {
  beforeAll(async () => {
    await connectDatabase(createTestDatabaseUri());
    await ensureIndexes();
  });

  afterEach(async () => {
    const models = Object.values(mongoose.models);
    await Promise.all(models.map((model) => model.deleteMany({})));
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await disconnectDatabase();
  });
}
