# Distributed Job Scheduler — API Reference

**Base URL:** `http://localhost:4000`
**Last updated:** 2026-07-05

---

## Table of Contents

- [Authentication](#authentication)
- [Health](#health)
- [Auth Endpoints](#auth-endpoints)
- [Organizations & Projects](#organizations--projects)
- [Queues](#queues)
- [Jobs](#jobs)
- [Recurring Jobs (Cron)](#recurring-jobs-cron)
- [Dead Letter Queue](#dead-letter-queue)
- [Workers](#workers)
- [Metrics](#metrics)
- [WebSocket](#websocket)

---

## Authentication

Two schemes are supported, chosen per route:

- `Authorization: Bearer <accessToken>` — dashboard/user flows. Access tokens expire in **15 minutes**; refresh tokens in **7 days** (`POST /auth/refresh` to rotate).
- `x-api-key: <project apiKey>` — programmatic use. Accepted as an **alternative** to a bearer token on **job routes** and **scheduled-job (cron) routes** only. All other routes require a JWT.

### Pagination

All list endpoints support `?page=&limit=` (default `20`, max `100`) and return:

```json
{
  "data": [...],
  "pagination": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 }
}
```

### Errors

All errors return:

```json
{ "error": { "message": "...", "code": "optional", "details": { } } }
```

---

## Health

| Method | Path      | Auth | Notes                                                |
| ------ | --------- | ---- | ----------------------------------------------------- |
| GET    | `/health` | none | `{ "status": "ok", "time": "<ISO timestamp>" }`       |

---

## Auth Endpoints

| Method | Path             | Body / Response                                                                                          |
| ------ | ---------------- | --------------------------------------------------------------------------------------------------------- |
| POST   | `/auth/signup`   | `{ email, password (min 8 chars), name }` → `201`, returns `{ user, accessToken, refreshToken }`          |
| POST   | `/auth/login`    | `{ email, password }` → `{ user, accessToken, refreshToken }`                                              |
| POST   | `/auth/refresh`  | `{ refreshToken }` → `{ accessToken, refreshToken }`                                                        |

---

## Organizations & Projects

| Method | Path                       Notes                                                                

| GET    | `/orgs`                 | Orgs the user owns or belongs to, with `_count` of projects/members                              |
| POST   | `/orgs`                 | `{ name }` — creator is auto-added as a member with role `OWNER`                                |
| GET    | `/projects`             | Projects across all orgs the user owns/belongs to, with `_count` of queues                       |
| POST   | `/projects`             | `{ name, orgId }` — returns the project including its `apiKey`; requires org membership/ownership |
| GET    | `/projects/:projectId`  | Includes `queues`                                                                                |

---

## Queues

> All routes below require a JWT and org/project membership.

| Method | Path                                               | Notes                
| GET    | `/projects/:projectId/queues`                     | Includes `retryPolicy`                                                          |
| POST   | `/projects/:projectId/queues`                     | `{ name, priority?, maxConcurrency?, retryPolicyId? }`                          |
| GET    | `/projects/:projectId/queues/:queueId`            | Includes `retryPolicy`                                                          |
| PATCH  | `/projects/:projectId/queues/:queueId`            | Partial update: `name`, `priority`, `maxConcurrency`, `retryPolicyId`, `isPaused` |
| POST   | `/projects/:projectId/queues/:queueId/pause`      | Sets `isPaused: true`                                                           |
| POST   | `/projects/:projectId/queues/:queueId/resume`     | Sets `isPaused: false`                                                          |
| GET    | `/projects/:projectId/queues/:queueId/stats`      | Status counts (SQL `GROUP BY`) + average completed-execution duration in ms     |

---

## Jobs

> Accepts either a JWT **or** `x-api-key`.

| Method | Path                                                       | Notes                                             
| POST   | `/projects/:projectId/queues/:queueId/jobs`                   | See timing modes below                                            |
| POST   | `/projects/:projectId/queues/:queueId/jobs/batch`             | `{ jobs: [...] }` (1–1000 items); returns `{ data, batchId }`     |
| GET    | `/projects/:projectId/queues/:queueId/jobs`                   | `?status=&type=&page=&limit=`                                     |
| GET    | `/projects/:projectId/queues/:queueId/jobs/:jobId`            | Includes `executions` (with logs) + `dlqEntry`                    |
| GET    | `/projects/:projectId/queues/:queueId/jobs/:jobId/executions` | Ordered by attempt number                                          |
| GET    | `/projects/:projectId/queues/:queueId/jobs/:jobId/logs`       | All logs across all executions of the job, chronological          |

### Job submission body

```json
{
  "type": "email.send",
  "payload": { "to": "user@example.com" },
  "priority": 0,
  "delaySeconds": 30,
  "runAt": "2026-08-01T12:00:00Z",
  "retryPolicyId": "uuid",
  "maxAttempts": 5,
  "idempotencyKey": "unique-string",
  "dependsOnJobId": "uuid"
}
```

- `type` and `payload` — required (`payload` defaults to `{}`).
- Omit `delaySeconds`/`runAt` → **immediate** (`status: PENDING`, `runAt: now`).
- `delaySeconds` → **delayed** (`runAt = now + delaySeconds`).
- `runAt` (future ISO timestamp) → **scheduled** (`status: SCHEDULED` if in the future).
- If both are supplied, `runAt` takes precedence over `delaySeconds`.
- `priority` / `retryPolicyId` default to the queue's own values if omitted.
- `idempotencyKey` → resubmitting the same key on the same queue returns the existing job with `200` and `"deduplicated": true` instead of creating a duplicate (enforced by a unique `(queueId, idempotencyKey)` constraint).
- `dependsOnJobId` → the job is only eligible for claiming once the referenced job's status is `COMPLETED` (checked via `EXISTS` in the worker's claim query).

---

## Recurring Jobs (Cron)

> Also accepts either a JWT **or** `x-api-key`.

| Method | Path                                          Body                                                           |

| POST   | `/projects/:projectId/queues/:queueId/scheduled-jobs`                 | `{ name, cronExpression, jobType, payloadTemplate }` — invalid cron expressions return `400` |
| GET    | `/projects/:projectId/queues/:queueId/scheduled-jobs`                 | List for the queue                                                                    |
| PATCH  | `/projects/:projectId/queues/:queueId/scheduled-jobs/:scheduledJobId/deactivate` | Sets `isActive: false`                                                    |

A background ticker (10s interval, guarded by a Postgres advisory lock so only one API instance acts) creates a new job from `payloadTemplate` whenever `nextRunAt` is due, skipping paused queues, and advances `nextRunAt`/`lastRunAt`.

---

## Dead Letter Queue

> JWT only.

| Method | Path                     Notes                                                                                                                     
| GET    | `/projects/:projectId/dlq`                     | Paginated, newest first, includes `job` + `job.queue`                                                                       |
| POST   | `/projects/:projectId/dlq/:dlqId/retry`        | Resets `attemptCount` to 0, status to `PENDING`, `runAt` to now, clears claim/error fields, and deletes the DLQ entry. Execution/log history is preserved. |

---

## Workers

> JWT only.

| Method | Path                                 | Notes                 
| GET    | `/workers`                           | Includes `effectiveStatus` — forced to `OFFLINE` if `lastSeenAt` is older than 30s, even if `status` says otherwise |
| GET    | `/workers/:workerId/heartbeats`      | Last 50 heartbeats, newest first                                                                          |

---

## Metrics

> JWT only.

| Method | Path                  | Notes                                                                                

| GET    | `/metrics/overview`    | `{ counts (by job status), workerCount, dlqCount }`                                    |
| GET    | `/metrics/throughput`  | Per-minute completed/failed execution counts for the last 60 minutes (via SQL `date_trunc`) |

---

## WebSocket

`ws://localhost:4000/ws`

- On connect, the server immediately sends `{ "type": "connected" }`.
- Every 4s (only while at least one client is connected), it broadcasts `{ "type": "overview", "counts": [...] }` — a `groupBy` of jobs by status.
- No auth is enforced on the socket itself.
- The dashboard also polls REST (e.g. `/metrics/overview` every 8s) independently of the socket, so live updates degrade gracefully if the connection drops.
