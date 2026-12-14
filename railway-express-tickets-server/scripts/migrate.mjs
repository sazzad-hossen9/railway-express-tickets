#!/usr/bin/env node
/**
 * Creates the domain indexes that production never builds automatically
 * (DATABASE_DESIGN.md §3.4 and §3.16). Safe to run repeatedly: MongoDB treats an
 * identical `createIndex` as a no-op.
 *
 * Usage:
 *   npm run db:migrate
 *   npm run db:migrate -- --dry-run
 */
import "dotenv/config";
import { MongoClient } from "mongodb";

const DB_NAME = "railwayDB";
const dryRun = process.argv.includes("--dry-run");

function fail(message) {
  console.error(`✖ ${message}`);
  process.exit(1);
}

const dbUrl = process.env.DB_URL?.trim();
if (!dbUrl) fail("DB_URL is missing. Run this from the server repository with .env present.");

const client = new MongoClient(dbUrl);

try {
  await client.connect();
  const db = client.db(DB_NAME);
  const trains = db.collection("trains");
  const auditlogs = db.collection("auditlogs");

  const duplicateCodes = await trains
    .aggregate([
      { $group: { _id: "$code", count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
    ])
    .toArray();

  if (duplicateCodes.length > 0) {
    fail(
      `Duplicate train codes block the unique index: ${duplicateCodes
        .map((row) => `${row._id} (${row.count})`)
        .join(", ")}. Resolve them first.`,
    );
  }

  const missingTimestamps = await trains
    .find({ $or: [{ createdAt: { $exists: false } }, { updatedAt: { $exists: false } }] })
    .toArray();

  if (dryRun) {
    console.log(
      `· would backfill createdAt/updatedAt on ${missingTimestamps.length} legacy train(s)`,
    );
  } else if (missingTimestamps.length > 0) {
    for (const train of missingTimestamps) {
      // The ObjectId embeds the insert instant, which is the best available value
      // for rows written before Mongoose timestamps existed. Keeps keyset pagination
      // correct because no train sorts without a createdAt.
      const createdAt = train.createdAt ?? train._id.getTimestamp();
      await trains.updateOne(
        { _id: train._id },
        { $set: { createdAt, updatedAt: train.updatedAt ?? createdAt } },
      );
    }
    console.log(`✔ backfilled timestamps on ${missingTimestamps.length} legacy train(s)`);
  }

  const specs = [
    { collection: trains, keys: { code: 1 }, options: { unique: true, name: "uniq_code" } },
    {
      collection: trains,
      keys: { createdBy: 1, createdAt: -1 },
      options: { name: "by_creator" },
    },
    { collection: trains, keys: { active: 1 }, options: { name: "by_active" } },
    {
      collection: auditlogs,
      keys: { entityType: 1, entityId: 1, at: -1 },
      options: { name: "by_entity" },
    },
    { collection: auditlogs, keys: { actorId: 1, at: -1 }, options: { name: "by_actor" } },
    { collection: auditlogs, keys: { action: 1, at: -1 }, options: { name: "by_action" } },
    {
      collection: auditlogs,
      keys: { at: 1 },
      // 2 years, matching the retention policy.
      options: { name: "retention_ttl", expireAfterSeconds: 60 * 60 * 24 * 730 },
    },
  ];

  for (const spec of specs) {
    const label = `${spec.collection.collectionName} {${Object.keys(spec.keys).join(", ")}}`;
    if (dryRun) {
      console.log(`· would ensure ${label} (${spec.options.name})`);
      continue;
    }
    await spec.collection.createIndex(spec.keys, spec.options);
    console.log(`✔ ${label} (${spec.options.name})`);
  }

  console.log(dryRun ? "Dry run complete. Nothing was changed." : "Indexes are up to date.");
} finally {
  await client.close();
}
