const cronParser = require("cron-parser");
const prisma = require("../lib/prisma");

const TICK_INTERVAL_MS = 10_000;

// Arbitrary constant used as the Postgres advisory lock key for the
// cron ticker. Advisory locks are session-scoped and cost nothing to
// take/release; this is the "distributed locking" bonus feature applied
// to a real problem: if you horizontally scale the API, only one
// instance should materialize a given recurring job's next run.
const TICKER_LOCK_KEY = 727364;

async function tick() {
  // pg_try_advisory_lock returns immediately with true/false rather than
  // blocking, so other instances just skip this tick if they lose the race.
  const [{ pg_try_advisory_lock: gotLock }] = await prisma.$queryRawUnsafe(
    `SELECT pg_try_advisory_lock(${TICKER_LOCK_KEY}) as pg_try_advisory_lock`
  );
  if (!gotLock) return;

  try {
    const due = await prisma.scheduledJob.findMany({
      where: { isActive: true, nextRunAt: { lte: new Date() } },
    });

    for (const sched of due) {
      await prisma.$transaction(async (tx) => {
        const queue = await tx.queue.findUnique({ where: { id: sched.queueId } });
        if (!queue || queue.isPaused) return;

        await tx.job.create({
          data: {
            queueId: sched.queueId,
            type: sched.jobType,
            payload: sched.payloadTemplate,
            priority: queue.priority,
            runAt: new Date(),
            status: "PENDING",
            retryPolicyId: queue.retryPolicyId,
            maxAttempts: 5,
          },
        });

        const next = cronParser.parseExpression(sched.cronExpression, { currentDate: new Date() }).next().toDate();
        await tx.scheduledJob.update({
          where: { id: sched.id },
          data: { lastRunAt: new Date(), nextRunAt: next },
        });
      });
    }
  } finally {
    await prisma.$queryRawUnsafe(`SELECT pg_advisory_unlock(${TICKER_LOCK_KEY})`);
  }
}

function startTicker() {
  setInterval(() => {
    tick().catch((err) => console.error("[ticker] error:", err));
  }, TICK_INTERVAL_MS);
  console.log(`[ticker] recurring-job scheduler started (every ${TICK_INTERVAL_MS / 1000}s)`);
}

module.exports = { startTicker };
