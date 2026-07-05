const express = require("express");
const crypto = require("crypto");
const prisma = require("../lib/prisma");
const asyncHandler = require("../utils/asyncHandler");
const { AppError } = require("../middleware/errorHandler");
const { authorizeProjectAccess, authenticateEither } = require("../middleware/auth");
const { parsePagination, paginatedResponse } = require("../utils/pagination");
const { validate, createJobSchema, batchJobSchema } = require("../validators/schemas");

const router = express.Router({ mergeParams: true });

// Job submission accepts either a dashboard JWT or a project API key,
// so external services can enqueue jobs directly with `x-api-key`.
router.use(authenticateEither);

async function resolveQueue(queueId, projectId) {
  const queue = await prisma.queue.findFirst({ where: { id: queueId, ...(projectId ? { projectId } : {}) } });
  if (!queue) throw new AppError(404, "Queue not found");
  return queue;
}

function buildJobData(queue, input) {
  const now = Date.now();
  let runAt = new Date(now);
  if (input.delaySeconds) runAt = new Date(now + input.delaySeconds * 1000);
  if (input.runAt) runAt = new Date(input.runAt);

  return {
    queueId: queue.id,
    type: input.type,
    payload: input.payload || {},
    priority: input.priority ?? queue.priority,
    runAt,
    status: runAt.getTime() > now ? "SCHEDULED" : "PENDING",
    retryPolicyId: input.retryPolicyId ?? queue.retryPolicyId,
    maxAttempts: input.maxAttempts ?? 5,
    idempotencyKey: input.idempotencyKey,
    dependsOnJobId: input.dependsOnJobId,
  };
}

// POST /projects/:projectId/queues/:queueId/jobs
// Handles immediate / delayed / scheduled single-job submission.
router.post(
  "/",
  authorizeProjectAccess,
  validate(createJobSchema),
  asyncHandler(async (req, res) => {
    const queue = await resolveQueue(req.params.queueId, req.params.projectId);

    if (req.body.idempotencyKey) {
      const existing = await prisma.job.findUnique({
        where: { queueId_idempotencyKey: { queueId: queue.id, idempotencyKey: req.body.idempotencyKey } },
      });
      if (existing) return res.status(200).json({ data: existing, deduplicated: true });
    }

    const job = await prisma.job.create({ data: buildJobData(queue, req.body) });
    res.status(201).json({ data: job });
  })
);

// POST /projects/:projectId/queues/:queueId/jobs/batch
router.post(
  "/batch",
  authorizeProjectAccess,
  validate(batchJobSchema),
  asyncHandler(async (req, res) => {
    const queue = await resolveQueue(req.params.queueId, req.params.projectId);
    const batchId = crypto.randomUUID();

    const jobsData = req.body.jobs.map((j) => ({ ...buildJobData(queue, j), batchId }));
    await prisma.job.createMany({ data: jobsData });

    const created = await prisma.job.findMany({ where: { batchId } });
    res.status(201).json({ data: created, batchId });
  })
);

router.get(
  "/",
  authorizeProjectAccess,
  asyncHandler(async (req, res) => {
    const { page, limit, skip, take } = parsePagination(req.query);
    const where = { queueId: req.params.queueId };
    if (req.query.status) where.status = req.query.status;
    if (req.query.type) where.type = req.query.type;

    const [rows, total] = await Promise.all([
      prisma.job.findMany({ where, skip, take, orderBy: { createdAt: "desc" } }),
      prisma.job.count({ where }),
    ]);

    res.json(paginatedResponse(rows, total, page, limit));
  })
);

router.get(
  "/:jobId",
  authorizeProjectAccess,
  asyncHandler(async (req, res) => {
    const job = await prisma.job.findFirst({
      where: { id: req.params.jobId, queueId: req.params.queueId },
      include: { executions: { orderBy: { attemptNumber: "asc" }, include: { logs: true } }, dlqEntry: true },
    });
    if (!job) throw new AppError(404, "Job not found");
    res.json({ data: job });
  })
);

router.get(
  "/:jobId/executions",
  authorizeProjectAccess,
  asyncHandler(async (req, res) => {
    const executions = await prisma.jobExecution.findMany({
      where: { jobId: req.params.jobId },
      orderBy: { attemptNumber: "asc" },
    });
    res.json({ data: executions });
  })
);

router.get(
  "/:jobId/logs",
  authorizeProjectAccess,
  asyncHandler(async (req, res) => {
    const logs = await prisma.jobLog.findMany({
      where: { execution: { jobId: req.params.jobId } },
      orderBy: { timestamp: "asc" },
    });
    res.json({ data: logs });
  })
);

module.exports = router;
