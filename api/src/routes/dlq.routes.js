const express = require("express");
const prisma = require("../lib/prisma");
const asyncHandler = require("../utils/asyncHandler");
const { AppError } = require("../middleware/errorHandler");
const { authenticate, authorizeProjectAccess } = require("../middleware/auth");
const { parsePagination, paginatedResponse } = require("../utils/pagination");

const router = express.Router({ mergeParams: true });
router.use(authenticate);

// GET /projects/:projectId/dlq
router.get(
  "/",
  authorizeProjectAccess,
  asyncHandler(async (req, res) => {
    const { page, limit, skip, take } = parsePagination(req.query);
    const where = { job: { queue: { projectId: req.params.projectId } } };

    const [rows, total] = await Promise.all([
      prisma.deadLetterEntry.findMany({
        where,
        skip,
        take,
        include: { job: { include: { queue: true } } },
        orderBy: { movedAt: "desc" },
      }),
      prisma.deadLetterEntry.count({ where }),
    ]);

    res.json(paginatedResponse(rows, total, page, limit));
  })
);

// POST /projects/:projectId/dlq/:dlqId/retry
// Re-enqueues a permanently-failed job: resets attempt count and status,
// leaves the execution/log history intact for audit purposes.
router.post(
  "/:dlqId/retry",
  authorizeProjectAccess,
  asyncHandler(async (req, res) => {
    const entry = await prisma.deadLetterEntry.findUnique({ where: { id: req.params.dlqId }, include: { job: true } });
    if (!entry) throw new AppError(404, "DLQ entry not found");

    const job = await prisma.job.update({
      where: { id: entry.jobId },
      data: {
        status: "PENDING",
        attemptCount: 0,
        runAt: new Date(),
        lastError: null,
        claimedBy: null,
        claimedAt: null,
      },
    });

    await prisma.deadLetterEntry.delete({ where: { id: entry.id } });

    res.json({ data: job });
  })
);

module.exports = router;
