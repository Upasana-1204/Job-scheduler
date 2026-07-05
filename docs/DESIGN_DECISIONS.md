# Design Decisions & Trade-offs

This document explains the key architectural decisions made while building the Distributed Job Scheduler and the trade-offs considered during development.


# 1. PostgreSQL as Both Database and Job Queue

### Decision

PostgreSQL is used as both the system of record and the job queue. Instead of introducing Redis or RabbitMQ, jobs are claimed directly from the database using:

```sql
SELECT ... FOR UPDATE SKIP LOCKED
```

### Why?

- Keeps all application and job data in a single database.
- Avoids synchronization issues between multiple systems.
- Provides transactional consistency.
- Simplifies deployment and maintenance.
- A proven approach used by projects like **Oban**, **GoodJob**, and **pg-boss**.

### Trade-off

A dedicated message broker can process extremely high job volumes more efficiently.

If the system grows significantly, Redis Pub/Sub can be added for worker notifications while PostgreSQL continues to store the authoritative job state.

---

# 2. Polling Workers Instead of Push Notifications

### Decision

Workers periodically poll the database (every **1.5 seconds** by default) instead of relying on PostgreSQL's `LISTEN/NOTIFY`.

### Why?

Polling is simpler and more reliable.

Even if a worker temporarily disconnects, it will automatically resume checking for jobs during the next polling cycle.

Polling also naturally supports delayed and scheduled jobs.

### Trade-off

- Slightly higher job execution latency.
- Small amount of database activity even when no jobs exist.

Future optimization could combine polling with `LISTEN/NOTIFY` to reduce latency.

---

# 3. Separate Job Execution History

### Decision

The system stores:

- **Job** → Current job status
- **JobExecution** → History of every execution attempt

### Why?

This makes it possible to view:

- First attempt failed
- Second attempt retried
- Third attempt succeeded

It also keeps the frequently updated `Job` table small and efficient.

### Trade-off

Viewing execution history requires one additional database join.

---

# 4. Reusable Retry Policies

### Decision

Retry policies are stored in a dedicated `RetryPolicy` table.

Queues use a default retry policy, while individual jobs can override it if needed.

### Why?

This avoids duplicating retry configurations across multiple queues.

Examples:

- Aggressive Retry
- Standard Retry
- Single Attempt

### Trade-off

One additional database lookup is required only when calculating retry delays.

---

# 5. Atomic Job Claiming

### Decision

Workers claim jobs using PostgreSQL row-level locking.

```sql
SELECT ...
FOR UPDATE SKIP LOCKED
```

### Why?

This guarantees:

- No duplicate execution
- Safe concurrent processing
- High throughput

Each worker automatically skips jobs already claimed by another worker.

### Trade-off

The implementation depends on database systems that support `SKIP LOCKED`, such as PostgreSQL and MySQL 8+.

---

# 6. Distributed Cron Scheduling

### Decision

Recurring jobs are protected using PostgreSQL's `pg_advisory_lock`.

### Why?

Only one API instance generates scheduled jobs, even when multiple API servers are running.

This prevents duplicate cron executions without requiring Redis or ZooKeeper.

---

# 7. Database-Level Idempotency

### Decision

Duplicate job submissions are prevented using a unique database constraint on:

```
(queueId, idempotencyKey)
```

### Why?

Database constraints eliminate race conditions that could occur with application-level checks.

Even if two requests arrive simultaneously, only one job will be inserted.

---

# Future Improvements

The following features were intentionally left as future enhancements:

## Rate Limiting

Limit the number of API requests using Redis token bucket algorithms.

---

## Queue Sharding

Partition large job tables across multiple database partitions to improve scalability.

---

## Role-Based Access Control (RBAC)

Extend the existing organization roles (Owner, Admin, Member) with route-level permissions.


# Summary

The project prioritizes **correctness**, **simplicity**, and **reliability** over unnecessary complexity.

Using PostgreSQL as the central coordination point allows the API, workers, and dashboard to operate consistently while supporting concurrent job processing, retries, scheduling, and failure recovery with minimal infrastructure.