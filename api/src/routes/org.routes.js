const express = require("express");
const prisma = require("../lib/prisma");
const asyncHandler = require("../utils/asyncHandler");
const { authenticate } = require("../middleware/auth");
const { validate, createOrgSchema } = require("../validators/schemas");

const router = express.Router();
router.use(authenticate);

// List organizations the current user owns or is a member of.
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const orgs = await prisma.organization.findMany({
      where: {
        OR: [{ ownerId: req.user.id }, { members: { some: { userId: req.user.id } } }],
      },
      include: { _count: { select: { projects: true, members: true } } },
    });
    res.json({ data: orgs });
  })
);

router.post(
  "/",
  validate(createOrgSchema),
  asyncHandler(async (req, res) => {
    const org = await prisma.organization.create({
      data: {
        name: req.body.name,
        ownerId: req.user.id,
        members: { create: { userId: req.user.id, role: "OWNER" } },
      },
    });
    res.status(201).json({ data: org });
  })
);

module.exports = router;
