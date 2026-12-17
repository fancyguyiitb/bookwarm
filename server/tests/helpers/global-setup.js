import { MongoMemoryServer } from 'mongodb-memory-server';

/** Runs one throwaway MongoDB for the whole suite. No configured database is ever used. */
export default async function setup(project) {
  const server = await MongoMemoryServer.create();
  project.provide('mongoUri', server.getUri());
  return () => server.stop();
}
