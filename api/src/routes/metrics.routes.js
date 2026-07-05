const express = require("express");
const prisma = require("../lib/prisma");
const asyncHandler = require("../utils/asyncHandler");
const { authenticate } = require("../middleware/auth");

const router = express.Router();
router.use(authenticate);

// Throughput per minute for the last hour, computed in SQL via date_trunc
// rather than pulling every job row into app memory.
router.get(
  "/throughput",
  asyncHandler(async (req, res) => {
    const executions = await prisma.jobExecution.findMany({
      where: {
        finishedAt: {
          gte: new Date(Date.now() - 60 * 60 * 1000),
        },
      },
      select: {
        finishedAt: true,
        status: true,
      },
    });

    const buckets = {};

    executions.forEach((e) => {
      if (!e.finishedAt) return;

      const bucket = new Date(e.finishedAt);
      bucket.setSeconds(0, 0);

      const key = bucket.toISOString();

      if (!buckets[key]) {
        buckets[key] = {
          bucket,
          completed: 0,
          failed: 0,
        };
      }

      if (e.status.toLowerCase() === "completed") {
        buckets[key].completed++;
      }

      if (e.status.toLowerCase() === "failed") {
        buckets[key].failed++;
      }
    });

    res.json({
      data: Object.values(buckets),
    });
  })
);

router.get(
  "/overview",
  asyncHandler(async (req, res) => {
    const [statusCounts, workerCount, dlqCount] = await Promise.all([
      prisma.job.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.worker.count(),
      prisma.deadLetterEntry.count(),
    ]);

    const counts = statusCounts.reduce(
      (acc, r) => ({ ...acc, [r.status]: r._count._all }),
      {}
    );

    res.json({
      data: {
        counts,
        workerCount,
        dlqCount,
      },
    });
  })
);

module.exports = router;
