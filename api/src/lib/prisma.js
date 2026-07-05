const { PrismaClient } = require("@prisma/client");

// Single shared instance across the app (Prisma recommends this pattern
// to avoid exhausting DB connections in dev with hot-reload).
const prisma = new PrismaClient({
  log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
});

module.exports = prisma;
