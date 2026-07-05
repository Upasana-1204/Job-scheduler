const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const http = require("http");
const { WebSocketServer } = require("ws");

const { errorHandler, notFoundHandler } = require("./middleware/errorHandler");
const { startTicker } = require("./scheduler/ticker");

const authRoutes = require("./routes/auth.routes");
const orgRoutes = require("./routes/org.routes");
const projectRoutes = require("./routes/project.routes");
const queueRoutes = require("./routes/queue.routes");
const jobRoutes = require("./routes/job.routes");
const scheduledJobRoutes = require("./routes/scheduledJob.routes");
const dlqRoutes = require("./routes/dlq.routes");
const workerRoutes = require("./routes/worker.routes");
const metricsRoutes = require("./routes/metrics.routes");

const app = express();
app.use(cors());
app.use(express.json());
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

app.get("/health", (req, res) => res.json({ status: "ok", time: new Date().toISOString() }));

app.use("/auth", authRoutes);
app.use("/orgs", orgRoutes);
app.use("/projects", projectRoutes);
app.use("/projects/:projectId/queues", queueRoutes);
app.use("/projects/:projectId/queues/:queueId/jobs", jobRoutes);
app.use("/projects/:projectId/queues/:queueId/scheduled-jobs", scheduledJobRoutes);
app.use("/projects/:projectId/dlq", dlqRoutes);
app.use("/workers", workerRoutes);
app.use("/metrics", metricsRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

const PORT = process.env.PORT || 4000;
const server = http.createServer(app);

// --- WebSocket: live dashboard updates ---
// The worker process publishes job-state-change events over a Postgres
// LISTEN/NOTIFY channel; this server relays them to connected dashboard
// clients. See worker/src/lib/notify.js for the publishing side.
const wss = new WebSocketServer({ server, path: "/ws" });

function broadcast(event) {
  const msg = JSON.stringify(event);
  wss.clients.forEach((client) => {
    if (client.readyState === 1) client.send(msg);
  });
}

wss.on("connection", (ws) => {
  ws.send(JSON.stringify({ type: "connected" }));
});

// Poll-based fallback publisher: emits a lightweight overview tick every
// few seconds so the dashboard has a live signal even if a client misses
// discrete events. Cheap because it's a single grouped count query.
const prisma = require("./lib/prisma");
setInterval(async () => {
  if (wss.clients.size === 0) return;
  try {
    const counts = await prisma.job.groupBy({ by: ["status"], _count: { _all: true } });
    broadcast({ type: "overview", counts });
  } catch (err) {
    console.error("[ws-tick] error:", err.message);
  }
}, 4000);

server.listen(PORT, () => {
  console.log(`API listening on port ${PORT}`);
  startTicker();
});

module.exports = { app, broadcast };
