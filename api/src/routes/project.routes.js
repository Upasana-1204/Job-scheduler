const express = require("express");
const prisma = require("../lib/prisma");
const asyncHandler = require("../utils/asyncHandler");
const { AppError } = require("../middleware/errorHandler");
const { authenticate } = require("../middleware/auth");
const { validate, createProjectSchema } = require("../validators/schemas");

const router = express.Router();
router.use(authenticate);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const projects = await prisma.project.findMany({
      where: {
        org: { OR: [{ ownerId: req.user.id }, { members: { some: { userId: req.user.id } } }] },
      },
      include: { _count: { select: { queues: true } } },
    });
    res.json({ data: projects });
  })
);

router.post(
  "/",
  validate(createProjectSchema),
  asyncHandler(async (req, res) => {
    const { name, orgId } = req.body;

    const org = await prisma.organization.findUnique({ where: { id: orgId }, include: { members: true } });
    if (!org) throw new AppError(404, "Organization not found");
    const allowed = org.ownerId === req.user.id || org.members.some((m) => m.userId === req.user.id);
    if (!allowed) throw new AppError(403, "Forbidden");

    const project = await prisma.project.create({ data: { name, orgId } });
    res.status(201).json({ data: project });
  })
);

router.get(
  "/:projectId",
  asyncHandler(async (req, res) => {
    const project = await prisma.project.findUnique({
      where: { id: req.params.projectId },
      include: { queues: true },
    });
    if (!project) throw new AppError(404, "Project not found");
    res.json({ data: project });
  })
);

module.exports = router;
