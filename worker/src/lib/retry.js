function computeRetryDelaySeconds(policy, attemptCount) {
  const strategy = policy?.strategy || "EXPONENTIAL";
  const baseDelaySec = policy?.baseDelaySec ?? 30;
  const maxDelaySec = policy?.maxDelaySec ?? 3600;
  const multiplier = policy?.multiplier ?? 2;

  let delay;
  switch (strategy) {
    case "FIXED":
      delay = baseDelaySec;
      break;
    case "LINEAR":
      delay = baseDelaySec * attemptCount;
      break;
    case "EXPONENTIAL":
    default:
      delay = baseDelaySec * Math.pow(multiplier, attemptCount - 1);
      break;
  }
  return Math.min(delay, maxDelaySec);
}

module.exports = { computeRetryDelaySeconds };
