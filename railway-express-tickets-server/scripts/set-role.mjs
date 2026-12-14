#!/usr/bin/env node
/**
 * Bootstrap role changes for local development.
 *
 * Better Auth's admin endpoints require the caller to be an admin, which is a
 * chicken-and-egg problem for the first administrator. This script writes the role
 * straight to Mongo, the same way a seed script would, so the admin plugin has an
 * admin to authenticate against afterwards.
 *
 * Usage:
 *   npm run role:set -- someone@example.com admin
 *   npm run role:set -- someone@example.com counter_staff
 *   npm run role:set -- someone@example.com passenger
 *
 * Production is refused unless `--force` is passed; provisioning there belongs in a
 * reviewed migration/runbook, not an ad-hoc command.
 */
import "dotenv/config";
import { MongoClient } from "mongodb";

const ROLES = ["passenger", "counter_staff", "admin"];
const DB_NAME = "railwayDB";

const args = process.argv.slice(2);
const force = args.includes("--force");
const [emailArg, roleArg] = args.filter((arg) => arg !== "--force");

function fail(message) {
  console.error(`✖ ${message}`);
  process.exit(1);
}

if (!emailArg || !roleArg) {
  fail(`Usage: npm run role:set -- <email> <${ROLES.join("|")}> [--force]`);
}

const email = emailArg.trim().toLowerCase();
const role = roleArg.trim();

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(`"${emailArg}" is not a valid email address.`);
if (!ROLES.includes(role)) fail(`Unknown role "${roleArg}". Choose one of: ${ROLES.join(", ")}.`);

if (process.env.NODE_ENV === "production" && !force) {
  fail("NODE_ENV=production. Re-run with --force only if this is an approved runbook step.");
}

const dbUrl = process.env.DB_URL?.trim();
if (!dbUrl) fail("DB_URL is missing. Run this from the server repository with .env present.");

const client = new MongoClient(dbUrl);

try {
  await client.connect();
  const users = client.db(DB_NAME).collection("user");
  const user = await users.findOne({ email }, { projection: { _id: 1, role: 1 } });

  if (!user) fail(`No account found for ${email}. Sign up in the web app first.`);

  const previous = user.role ?? "passenger";
  if (previous === role) {
    console.log(`= ${email} already has the "${role}" role. Nothing to do.`);
  } else {
    await users.updateOne({ _id: user._id }, { $set: { role } });
    console.log(`✔ ${email}: ${previous} → ${role}`);
  }

  console.log("  The user's next API request sees the new role; no re-login required.");
} finally {
  await client.close();
}
