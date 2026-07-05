/**
 * Computes the delay (in seconds) before the next retry attempt.
 * `attemptCount` is the number of attempts already made (1 after the first failure).
 */
function computeRetryDelaySeconds(policy, attemptCount) {
  const { strategy, baseDelaySec, maxDelaySec, multiplier } = policy;

  let delay;
  switch (strategy) {
    case "FIXED":
      delay = baseDelaySec;
      break;
    case "LINEAR":
      delay = baseDelaySec * attemptCount;
      break;
    case "EXPONENTIAL":
      delay = baseDelaySec * Math.pow(multiplier || 2, attemptCount - 1);
      break;
    default:
      delay = baseDelaySec;
  }

  return Math.min(delay, maxDelaySec);
}

const DEFAULT_RETRY_POLICY = {
  strategy: "EXPONENTIAL",
  baseDelaySec: 30,
  maxDelaySec: 3600,
  multiplier: 2,
  maxAttempts: 5,
};

module.exports = { computeRetryDelaySeconds, DEFAULT_RETRY_POLICY };
