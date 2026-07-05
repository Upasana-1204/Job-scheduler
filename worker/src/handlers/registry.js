// Add new job types here. Each handler receives the job's payload and a
// `log(message, level)` helper for writing to JobLog, and should throw on
// failure (the worker catches it and drives the retry/DLQ logic).
const handlers = {
  "email.send": async (payload, log) => {
    log(`Sending email to ${payload.to || "unknown"}`);
    await sleep(300);
    if (payload.simulateFailure) throw new Error("SMTP connection refused");
    return { sent: true };
  },

  "report.generate": async (payload, log) => {
    log(`Generating report: ${payload.reportType || "generic"}`);
    await sleep(800);
    return { rows: payload.rows || 0 };
  },

  "webhook.dispatch": async (payload, log) => {
    log(`Dispatching webhook to ${payload.url}`);
    await sleep(200);
    if (!payload.url) throw new Error("Missing webhook url");
    return { delivered: true };
  },

  "noop": async (payload, log) => {
    log("no-op job executed");
    return {};
  },
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getHandler(type) {
  return handlers[type] || handlers["noop"];
}

module.exports = { getHandler, handlers };
