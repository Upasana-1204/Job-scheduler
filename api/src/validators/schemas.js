const { z } = require("zod");

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, "Password must be at least 8 characters"),
  name: z.string().min(1),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const createOrgSchema = z.object({
  name: z.string().min(1),
});

const createProjectSchema = z.object({
  name: z.string().min(1),
  orgId: z.string().uuid(),
});

const retryPolicySchema = z.object({
  name: z.string().min(1),
  strategy: z.enum(["FIXED", "LINEAR", "EXPONENTIAL"]),
  baseDelaySec: z.number().int().positive().default(30),
  maxDelaySec: z.number().int().positive().default(3600),
  multiplier: z.number().positive().default(2),
  maxAttempts: z.number().int().positive().default(5),
});

const createQueueSchema = z.object({
  name: z.string().min(1),
  priority: z.number().int().default(0),
  maxConcurrency: z.number().int().positive().default(5),
  retryPolicyId: z.string().uuid().optional().nullable(),
});

const updateQueueSchema = createQueueSchema.partial().extend({
  isPaused: z.boolean().optional(),
});

// A single job submission accepts one of several timing modes:
// immediate (no runAt/cron), delayed (delaySeconds), scheduled (runAt),
// or recurring (cronExpression handled by a separate endpoint).
const createJobSchema = z.object({
  type: z.string().min(1),
  payload: z.record(z.any()).default({}),
  priority: z.number().int().optional(),
  delaySeconds: z.number().int().nonnegative().optional(),
  runAt: z.string().datetime().optional(),
  retryPolicyId: z.string().uuid().optional().nullable(),
  maxAttempts: z.number().int().positive().optional(),
  idempotencyKey: z.string().optional(),
  dependsOnJobId: z.string().uuid().optional(),
});

const batchJobSchema = z.object({
  jobs: z.array(createJobSchema).min(1).max(1000),
});

const createScheduledJobSchema = z.object({
  name: z.string().min(1),
  cronExpression: z.string().min(1),
  jobType: z.string().min(1),
  payloadTemplate: z.record(z.any()).default({}),
});

function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        error: {
          message: "Validation failed",
          details: result.error.flatten(),
        },
      });
    }
    req.body = result.data;
    next();
  };
}

module.exports = {
  validate,
  signupSchema,
  loginSchema,
  createOrgSchema,
  createProjectSchema,
  retryPolicySchema,
  createQueueSchema,
  updateQueueSchema,
  createJobSchema,
  batchJobSchema,
  createScheduledJobSchema,
};
