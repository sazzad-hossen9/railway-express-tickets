import app from "./app.ts";
import { connectToMongoDB, connectToMongoose } from "./app/config/db.ts";
import { env } from "./app/config/env.ts";

async function start(): Promise<void> {
  await connectToMongoDB();
  await connectToMongoose();
  app.listen(env.port, () => {
    console.log(`API listening on http://localhost:${env.port}`);
  });
}

start().catch((error: unknown) => {
  console.error("Failed to start the API:", error instanceof Error ? error.message : error);
  process.exit(1);
});
