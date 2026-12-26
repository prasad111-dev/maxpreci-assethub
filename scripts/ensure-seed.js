/* eslint-disable @typescript-eslint/no-require-imports */
// Runs on first boot of a fresh deployment (e.g. Render).
// If the database has no user accounts yet, runs the seed script once to create
// the initial accounts, policy and demo inventory. Later boots skip seeding so
// real data is never touched.
//
// Set SKIP_AUTO_SEED=true to disable this behaviour.
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");

async function main() {
  if (process.env.SKIP_AUTO_SEED === "true") {
    console.log("SKIP_AUTO_SEED=true — skipping initial seed check.");
    return;
  }

  const prisma = new PrismaClient();
  let userCount = 0;
  try {
    userCount = await prisma.user.count();
  } finally {
    await prisma.$disconnect();
  }

  if (userCount > 0) {
    console.log(`Database already initialised (${userCount} users) — skipping seed.`);
    return;
  }

  console.log("Fresh database detected — seeding initial accounts, policy and demo inventory…");
  execFileSync(process.execPath, [path.join(__dirname, "..", "prisma", "seed.js")], {
    stdio: "inherit",
    env: process.env,
  });
}

main().catch((err) => {
  console.error("Initial seed failed:", err);
  process.exit(1);
});
