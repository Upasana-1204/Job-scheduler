const { computeRetryDelaySeconds } = require("../src/lib/retry");

describe("computeRetryDelaySeconds", () => {
  test("fixed strategy always returns baseDelaySec", () => {
    const policy = { strategy: "FIXED", baseDelaySec: 30, maxDelaySec: 3600, multiplier: 2 };
    expect(computeRetryDelaySeconds(policy, 1)).toBe(30);
    expect(computeRetryDelaySeconds(policy, 5)).toBe(30);
  });

  test("linear strategy scales with attempt count", () => {
    const policy = { strategy: "LINEAR", baseDelaySec: 10, maxDelaySec: 3600, multiplier: 2 };
    expect(computeRetryDelaySeconds(policy, 1)).toBe(10);
    expect(computeRetryDelaySeconds(policy, 3)).toBe(30);
  });

  test("exponential strategy doubles each attempt by default multiplier", () => {
    const policy = { strategy: "EXPONENTIAL", baseDelaySec: 5, maxDelaySec: 3600, multiplier: 2 };
    expect(computeRetryDelaySeconds(policy, 1)).toBe(5);
    expect(computeRetryDelaySeconds(policy, 2)).toBe(10);
    expect(computeRetryDelaySeconds(policy, 4)).toBe(40);
  });

  test("delay is capped at maxDelaySec", () => {
    const policy = { strategy: "EXPONENTIAL", baseDelaySec: 100, maxDelaySec: 500, multiplier: 3 };
    expect(computeRetryDelaySeconds(policy, 5)).toBe(500);
  });
});
