const jwt = require("jsonwebtoken");
const prisma = require("../lib/prisma");
const { AppError } = require("./errorHandler");

const JWT_SECRET = process.env.JWT_SECRET || "dev_secret_change_me";

// Verifies a user's JWT access token (dashboard / interactive use).
function authenticate(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return next(new AppError(401, "Missing bearer token"));

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload; // { id, email, role }
    next();
  } catch (err) {
    next(new AppError(401, "Invalid or expired token"));
  }
}

// Verifies a project API key (for programmatic job submission from
// external services, e.g. `x-api-key` header) as an alternative to JWT.
async function authenticateApiKey(req, res, next) {
  const apiKey = req.headers["x-api-key"];
  if (!apiKey) return next(new AppError(401, "Missing x-api-key header"));

  const project = await prisma.project.findUnique({ where: { apiKey } });
  if (!project) return next(new AppError(401, "Invalid API key"));

  req.project = project;
  next();
}

// Accepts either a valid JWT (dashboard) or a valid project API key
// (programmatic submission) — used on job-submission routes.
async function authenticateEither(req, res, next) {
  if (req.headers["x-api-key"]) return authenticateApiKey(req, res, next);
  return authenticate(req, res, next);
}

// Confirms the authenticated user belongs to the org owning `req.params.projectId`
// (or a project resolved earlier in the chain). Must run after `authenticate`.
async function authorizeProjectAccess(req, res, next) {
  if (req.project) return next(); // already resolved via API key

  const projectId = req.params.projectId || req.body.projectId;
  if (!projectId) return next(new AppError(400, "projectId is required"));

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: { org: { include: { members: true } } },
  });
  if (!project) return next(new AppError(404, "Project not found"));

  const isMember = project.org.members.some((m) => m.userId === req.user.id);
  const isOwner = project.org.ownerId === req.user.id;
  if (!isMember && !isOwner) return next(new AppError(403, "Forbidden: not a member of this organization"));

  req.project = project;
  next();
}

module.exports = { authenticate, authenticateApiKey, authenticateEither, authorizeProjectAccess, JWT_SECRET };
