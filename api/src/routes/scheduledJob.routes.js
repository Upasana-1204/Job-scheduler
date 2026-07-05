const express = require("express");
const cronParser = require("cron-parser");
const prisma = require("../lib/prisma");
const asyncHandler = require("../utils/asyncHandler");
const { AppError } = require("../middleware/errorHandler");
const { authenticateEither, authorizeProjectAccess } = require("../middleware/auth");
const { validate, createScheduledJobSchema } = require("../validators/schemas");

const router = express.Router({ mergeParams: true });
router.use(authenticateEither);

// POST /projects/:projectId/queues/:queueId/scheduled-jobs
router.post(
  "/",
  authorizeProjectAccess,
  validate(createScheduledJobSchema),
  asyncHandler(async (req, res) => {
    const queue = await prisma.queue.findFirst({
      where: { id: req.params.queueId, projectId: req.params.projectId },
    });
    if (!queue) throw new AppError(404, "Queue not found");

    let nextRunAt;
    try {
      nextRunAt = cronParser.parseExpression(req.body.cronExpression).next().toDate();
    } catch {
      throw new AppError(400, "Invalid cron expression");
    }

    const scheduled = await prisma.scheduledJob.create({
      data: { ...req.body, queueId: queue.id, nextRunAt },
    });
    res.status(201).json({ data: scheduled });
  })
);

router.get(
  "/",
  authorizeProjectAccess,
  asyncHandler(async (req, res) => {
    const rows = await prisma.scheduledJob.findMany({ where: { queueId: req.params.queueId } });
    res.json({ data: rows });
  })
);

router.patch(
  "/:scheduledJobId/deactivate",
  authorizeProjectAccess,
  asyncHandler(async (req, res) => {
    const updated = await prisma.scheduledJob.update({
      where: { id: req.params.scheduledJobId },
      data: { isActive: false },
    });
    res.json({ data: updated });
  })
);

module.exports = router;
