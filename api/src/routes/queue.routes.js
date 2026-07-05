const express = require("express");
const prisma = require("../lib/prisma");
const asyncHandler = require("../utils/asyncHandler");
const { AppError } = require("../middleware/errorHandler");
const { authenticate, authorizeProjectAccess } = require("../middleware/auth");
const { validate, createQueueSchema, updateQueueSchema } = require("../validators/schemas");

const router = express.Router({ mergeParams: true });
router.use(authenticate);

// GET /projects/:projectId/queues
router.get(
  "/",
  authorizeProjectAccess,
  asyncHandler(async (req, res) => {
    const queues = await prisma.queue.findMany({
      where: { projectId: req.params.projectId },
      include: { retryPolicy: true },
      orderBy: { createdAt: "desc" },
    });
    res.json({ data: queues });
  })
);

router.post(
  "/",
  authorizeProjectAccess,
  validate(createQueueSchema),
  asyncHandler(async (req, res) => {
    const queue = await prisma.queue.create({
      data: { ...req.body, projectId: req.params.projectId },
    });
    res.status(201).json({ data: queue });
  })
);

router.get(
  "/:queueId",
  authorizeProjectAccess,
  asyncHandler(async (req, res) => {
    const queue = await prisma.queue.findFirst({
      where: { id: req.params.queueId, projectId: req.params.projectId },
      include: { retryPolicy: true },
    });
    if (!queue) throw new AppError(404, "Queue not found");
    res.json({ data: queue });
  })
);

router.patch(
  "/:queueId",
  authorizeProjectAccess,
  validate(updateQueueSchema),
  asyncHandler(async (req, res) => {
    const queue = await prisma.queue.updateMany({
      where: { id: req.params.queueId, projectId: req.params.projectId },
      data: req.body,
    });
    if (queue.count === 0) throw new AppError(404, "Queue not found");
    const updated = await prisma.queue.findUnique({ where: { id: req.params.queueId } });
    res.json({ data: updated });
  })
);

router.post(
  "/:queueId/pause",
  authorizeProjectAccess,
  asyncHandler(async (req, res) => {
    const updated = await prisma.queue.update({ where: { id: req.params.queueId }, data: { isPaused: true } });
    res.json({ data: updated });
  })
);

router.post(
  "/:queueId/resume",
  authorizeProjectAccess,
  asyncHandler(async (req, res) => {
    const updated = await prisma.queue.update({ where: { id: req.params.queueId }, data: { isPaused: false } });
    res.json({ data: updated });
  })
);

// Aggregate stats computed in SQL (not pulled into app memory row by row).
router.get(
  "/:queueId/stats",
  authorizeProjectAccess,
  asyncHandler(async (req, res) => {
    const { queueId } = req.params;

    const [statusCounts, avgDuration] = await Promise.all([
      prisma.job.groupBy({
        by: ["status"],
        where: { queueId },
        _count: { _all: true },
      }),
      prisma.jobExecution.aggregate({
        where: { job: { queueId }, status: "completed" },
        _avg: { durationMs: true },
      }),
    ]);

    const counts = statusCounts.reduce((acc, row) => {
      acc[row.status] = row._count._all;
      return acc;
    }, {});

    res.json({
      data: {
        queueId,
        counts,
        avgExecutionMs: avgDuration._avg.durationMs || 0,
      },
    });
  })
);

module.exports = router;
