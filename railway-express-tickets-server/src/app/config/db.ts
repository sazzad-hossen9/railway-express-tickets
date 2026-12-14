import { MongoClient, type Db } from "mongodb";
import { env } from "./env.ts";

const DB_NAME = "railwayDB";

// One client per process: Better Auth's Mongo adapter needs the same client to run
// transactions, and the domain repositories will reuse it later.
export const mongoClient = new MongoClient(env.dbUrl);
export const db: Db = mongoClient.db(DB_NAME);

export async function connectToMongoDB(): Promise<Db> {
  await mongoClient.connect();
  await db.command({ ping: 1 });
  console.log(`MongoDB connected (${DB_NAME})`);
  return db;
}

export async function disconnectFromMongoDB(): Promise<void> {
  await mongoClient.close();
}
