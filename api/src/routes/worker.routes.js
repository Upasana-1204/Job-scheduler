const express = require("express");
const prisma = require("../lib/prisma");
const asyncHandler = require("../utils/asyncHandler");
const { authenticate } = require("../middleware/auth");

const router = express.Router();
router.use(authenticate);

// A worker is considered "stale"/offline if no heartbeat in the last 30s.
const STALE_THRESHOLD_MS = 30_000;

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const workers = await prisma.worker.findMany({
      orderBy: { lastSeenAt: "desc" },
      include: { _count: { select: { jobs: true } } },
    });

    const now = Date.now();
    const enriched = workers.map((w) => ({
      ...w,
      effectiveStatus:
        now - new Date(w.lastSeenAt).getTime() > STALE_THRESHOLD_MS ? "OFFLINE" : w.status,
    }));

    res.json({ data: enriched });
  })
);

router.get(
  "/:workerId/heartbeats",
  asyncHandler(async (req, res) => {
    const heartbeats = await prisma.workerHeartbeat.findMany({
      where: { workerId: req.params.workerId },
      orderBy: { timestamp: "desc" },
      take: 50,
    });
    res.json({ data: heartbeats });
  })
);

module.exports = router;
