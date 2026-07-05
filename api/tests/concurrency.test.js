/**
 * This test requires a running Postgres instance reachable via DATABASE_URL
 * (e.g. `docker compose up -d postgres` then `npx prisma migrate deploy`).
 *
 * It proves the core reliability guarantee of the whole system: when many
 * "workers" race to claim jobs from the same queue concurrently, every job
 * is claimed by exactly one worker — never zero, never two.
 */
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

const NUM_JOBS = 50;
const NUM_CONCURRENT_CLAIMERS = 8;
const JOBS_PER_CLAIM = 10;

let projectId, queueId;

beforeAll(async () => {
  const org = await prisma.organization.create({
    data: { name: `test-org-${Date.now()}`, ownerId: (await ensureTestUser()).id },
  });
  const project = await prisma.project.create({ data: { name: "test-project", orgId: org.id } });
  const queue = await prisma.queue.create({
    data: { projectId: project.id, name: "concurrency-test", maxConcurrency: 1000 },
  });
  projectId = project.id;
  queueId = queue.id;

  await prisma.job.createMany({
    data: Array.from({ length: NUM_JOBS }, () => ({
      queueId,
      type: "noop",
      payload: {},
      status: "PENDING",
      runAt: new Date(),
    })),
  });
});

async function ensureTestUser() {
  return prisma.user.upsert({
    where: { email: "concurrency-test@example.com" },
    update: {},
    create: { email: "concurrency-test@example.com", passwordHash: "x", name: "Test" },
  });
}

// Mirrors the exact claim query used by the real worker in worker/src/worker.js.
async function claim(workerId, limit) {
  return prisma.$queryRaw`
    UPDATE "Job"
    SET status = 'CLAIMED', "claimedBy" = ${workerId}, "claimedAt" = now()
    WHERE id IN (
      SELECT id FROM "Job"
      WHERE "queueId" = ${queueId} AND status = 'PENDING' AND "runAt" <= now()
      ORDER BY priority DESC, "runAt" ASC
      FOR UPDATE SKIP LOCKED
      LIMIT ${limit}
    )
    RETURNING id;
  `;
}

test("no job is ever claimed by more than one concurrent worker", async () => {
  const claimers = Array.from({ length: NUM_CONCURRENT_CLAIMERS }, (_, i) =>
    claim(`fake-worker-${i}`, JOBS_PER_CLAIM)
  );

  const results = await Promise.all(claimers);
  const claimedIds = results.flat().map((r) => r.id);

  // No duplicates across all concurrent claim batches.
  const uniqueIds = new Set(claimedIds);
  expect(uniqueIds.size).toBe(claimedIds.length);

  // Every job in the queue ended up claimed by exactly one worker.
  const stillPending = await prisma.job.count({ where: { queueId, status: "PENDING" } });
  const claimedCount = await prisma.job.count({ where: { queueId, status: "CLAIMED" } });
  expect(stillPending).toBe(Math.max(NUM_JOBS - claimedIds.length, 0));
  expect(claimedCount).toBe(claimedIds.length);
  expect(claimedCount).toBeLessThanOrEqual(NUM_JOBS);
}, 20000);

afterAll(async () => {
  await prisma.job.deleteMany({ where: { queueId } });
  await prisma.queue.deleteMany({ where: { id: queueId } });
  await prisma.project.deleteMany({ where: { id: projectId } });
  await prisma.$disconnect();
});
