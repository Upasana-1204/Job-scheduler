const crypto = require("crypto");
const os = require("os");
const prisma = require("./lib/prisma");
const { getHandler } = require("./handlers/registry");
const { computeRetryDelaySeconds } = require("./lib/retry");

const WORKER_ID = crypto.randomUUID();
const HOSTNAME = os.hostname();
const PID = process.pid;

const GLOBAL_CONCURRENCY = parseInt(process.env.WORKER_CONCURRENCY || "5", 10);
const POLL_INTERVAL_MS = parseInt(process.env.POLL_INTERVAL_MS || "1500", 10);
const HEARTBEAT_INTERVAL_MS = parseInt(process.env.HEARTBEAT_INTERVAL_MS || "5000", 10);
const STALE_WORKER_TIMEOUT_MS = 30_000;

let activeJobs = 0;
let shuttingDown = false;
let pollTimer = null;
let heartbeatTimer = null;

// ---------- Registration ----------

async function registerWorker() {
  await prisma.worker.create({
    data: { id: WORKER_ID, hostname: HOSTNAME, pid: PID, status: "IDLE", queuesAssigned: [] },
  });
  console.log(`[worker ${WORKER_ID}] registered (pid=${PID}, host=${HOSTNAME})`);
}

async function sendHeartbeat() {
  try {
    await prisma.$transaction([
      prisma.worker.update({
        where: { id: WORKER_ID },
        data: { lastSeenAt: new Date(), status: activeJobs > 0 ? "BUSY" : "IDLE" },
      }),
      prisma.workerHeartbeat.create({
        data: { workerId: WORKER_ID, activeJobCount: activeJobs },
      }),
    ]);
  } catch (err) {
    console.error(`[worker ${WORKER_ID}] heartbeat failed:`, err.message);
  }
}

// Re-queues jobs whose claiming worker has gone silent (crashed / killed -9
// without a graceful shutdown), so a dead worker never permanently strands work.
async function reapStaleClaims() {
  const cutoff = new Date(Date.now() - STALE_WORKER_TIMEOUT_MS);
  const staleWorkers = await prisma.worker.findMany({
    where: { lastSeenAt: { lt: cutoff }, status: { not: "OFFLINE" } },
  });

  for (const w of staleWorkers) {
    await prisma.worker.update({ where: { id: w.id }, data: { status: "OFFLINE" } });
    const requeued = await prisma.job.updateMany({
      where: { claimedBy: w.id, status: { in: ["CLAIMED", "RUNNING"] } },
      data: { status: "PENDING", claimedBy: null, claimedAt: null },
    });
    if (requeued.count > 0) {
      console.log(`[worker ${WORKER_ID}] reaped ${requeued.count} job(s) from stale worker ${w.id}`);
    }
  }
}

// ---------- Atomic claiming ----------
// This is the core correctness guarantee of the whole system: FOR UPDATE
// SKIP LOCKED means two workers racing on the same queue can never claim
// the same row. Whichever worker's transaction locks a row first "wins";
// the other simply skips it and moves on to the next available row instead
// of blocking or erroring.
async function claimJobs(availableSlots) {
  if (availableSlots <= 0) return [];

  const eligibleQueues = await prisma.queue.findMany({ where: { isPaused: false }, select: { id: true, maxConcurrency: true } });
  if (eligibleQueues.length === 0) return [];

  const claimed = [];

  for (const queue of eligibleQueues) {
    if (claimed.length >= availableSlots) break;

    const runningInQueue = await prisma.job.count({ where: { queueId: queue.id, status: { in: ["CLAIMED", "RUNNING"] } } });
    const queueSlots = Math.max(queue.maxConcurrency - runningInQueue, 0);
    const slots = Math.min(queueSlots, availableSlots - claimed.length);
    if (slots <= 0) continue;

    const rows = await prisma.$queryRaw`
      UPDATE "Job"
      SET status = 'CLAIMED', "claimedBy" = ${WORKER_ID}, "claimedAt" = now()
      WHERE id IN (
        SELECT id FROM "Job"
        WHERE "queueId" = ${queue.id}
          AND status = 'PENDING'
          AND "runAt" <= now()
          AND ("dependsOnJobId" IS NULL OR EXISTS (
                SELECT 1 FROM "Job" dep WHERE dep.id = "Job"."dependsOnJobId" AND dep.status = 'COMPLETED'
              ))
        ORDER BY priority DESC, "runAt" ASC
        FOR UPDATE SKIP LOCKED
        LIMIT ${slots}
      )
      RETURNING *;
    `;
    claimed.push(...rows);
  }

  return claimed;
}

// ---------- Execution ----------

async function executeJob(job) {
  activeJobs += 1;
  const attemptNumber = job.attemptCount + 1;

  await prisma.job.update({
    where: { id: job.id },
    data: { status: "RUNNING", startedAt: new Date(), attemptCount: attemptNumber },
  });

  const execution = await prisma.jobExecution.create({
    data: { jobId: job.id, attemptNumber, workerId: WORKER_ID, status: "running" },
  });

  const log = (message, level = "info") => {
    prisma.jobLog.create({ data: { executionId: execution.id, level, message } }).catch(() => {});
  };

  const startedAt = Date.now();
  try {
    const handler = getHandler(job.type);
    await handler(job.payload, log);

    const durationMs = Date.now() - startedAt;
    await prisma.$transaction([
      prisma.jobExecution.update({
        where: { id: execution.id },
        data: { status: "completed", finishedAt: new Date(), durationMs },
      }),
      prisma.job.update({
        where: { id: job.id },
        data: { status: "COMPLETED", finishedAt: new Date() },
      }),
    ]);
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    await prisma.jobExecution.update({
      where: { id: execution.id },
      data: { status: "failed", finishedAt: new Date(), durationMs, errorMessage: err.message, errorStack: err.stack },
    });
    await handleFailure(job, attemptNumber, err);
  } finally {
    activeJobs -= 1;
  }
}

async function handleFailure(job, attemptNumber, err) {
  const policy = job.retryPolicyId
    ? await prisma.retryPolicy.findUnique({ where: { id: job.retryPolicyId } })
    : null;

  const maxAttempts = policy?.maxAttempts ?? job.maxAttempts ?? 5;

  if (attemptNumber >= maxAttempts) {
    // Permanent failure -> Dead Letter Queue
    await prisma.$transaction([
      prisma.job.update({ where: { id: job.id }, data: { status: "DEAD", lastError: err.message, finishedAt: new Date() } }),
      prisma.deadLetterEntry.create({
        data: {
          jobId: job.id,
          finalError: err.message,
          attemptCount: attemptNumber,
          originalPayload: job.payload,
        },
      }),
    ]);
    console.log(`[worker ${WORKER_ID}] job ${job.id} moved to DLQ after ${attemptNumber} attempts`);
    return;
  }

  const delaySec = computeRetryDelaySeconds(policy, attemptNumber);
  const nextRunAt = new Date(Date.now() + delaySec * 1000);

  await prisma.job.update({
    where: { id: job.id },
    data: {
      status: "PENDING",
      runAt: nextRunAt,
      lastError: err.message,
      claimedBy: null,
      claimedAt: null,
    },
  });
  console.log(`[worker ${WORKER_ID}] job ${job.id} failed (attempt ${attemptNumber}); retrying in ${delaySec}s`);
}

// ---------- Main loop ----------

async function pollAndExecute() {
  if (shuttingDown) return;

  try {
    await reapStaleClaims();

    const availableSlots = GLOBAL_CONCURRENCY - activeJobs;
    const jobs = await claimJobs(availableSlots);

    for (const job of jobs) {
      // Fire-and-forget: each job runs concurrently up to GLOBAL_CONCURRENCY.
      executeJob(job).catch((err) => console.error(`[worker ${WORKER_ID}] unexpected execution error:`, err));
    }
  } catch (err) {
    console.error(`[worker ${WORKER_ID}] poll loop error:`, err.message);
  } finally {
    if (!shuttingDown) pollTimer = setTimeout(pollAndExecute, POLL_INTERVAL_MS);
  }
}

// ---------- Graceful shutdown ----------

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[worker ${WORKER_ID}] received ${signal}, draining in-flight jobs...`);

  clearTimeout(pollTimer);
  clearInterval(heartbeatTimer);

  const deadline = Date.now() + 30_000; // wait up to 30s for in-flight jobs
  while (activeJobs > 0 && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 500));
  }

  await prisma.worker.update({ where: { id: WORKER_ID }, data: { status: "OFFLINE" } }).catch(() => {});
  await prisma.$disconnect();
  console.log(`[worker ${WORKER_ID}] shutdown complete (${activeJobs} job(s) still in flight if any)`);
  process.exit(0);
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

// ---------- Boot ----------

(async function main() {
  await registerWorker();
  heartbeatTimer = setInterval(sendHeartbeat, HEARTBEAT_INTERVAL_MS);
  await sendHeartbeat();
  pollAndExecute();
})().catch((err) => {
  console.error("Fatal worker startup error:", err);
  process.exit(1);
});
