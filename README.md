# Distributed Job Scheduler
A production-inspired distributed job scheduling platform that processes background tasks reliably using **PostgreSQL**, **independent workers**, and a **real-time dashboard**.

---

# Overview

This project is designed to execute background jobs efficiently and reliably. Instead of performing long-running tasks immediately, the system stores them as jobs inside a queue. Independent worker processes continuously monitor the queue, safely claim available jobs, execute them, and update their status.

The API, workers, and dashboard communicate through **PostgreSQL**, which acts as the central coordination point.

### Example Background Jobs

- Sending emails
- Generating reports
- Processing uploaded files
- Running scheduled tasks
- Data synchronization

---

# Project Structure

```text
job-scheduler/
├── api/                 # Express.js REST API
├── worker/              # Background worker service
├── frontend/            # React + Vite dashboard
├── docs/                # Architecture, ER diagram, API docs
├── docker-compose.yml
└── README.md
```

---

# System Components

## API

The API is responsible for:

- User Authentication
- Organization Management
- Project Management
- Queue Management
- Job Submission
- Queue Statistics
- WebSocket Updates
- Dead Letter Queue Management

---

## Worker

The worker runs independently from the API.

Responsibilities:

- Poll pending jobs
- Safely claim jobs
- Execute jobs
- Retry failed jobs
- Send heartbeat updates
- Move permanently failed jobs to the Dead Letter Queue (DLQ)

Multiple workers can run simultaneously without processing the same job twice.

---

## Frontend

The React dashboard allows users to:

- Login/Register
- Create Organizations
- Create Projects
- Create Queues
- Submit Jobs
- View Queue Statistics
- Monitor Workers
- Inspect Failed Jobs
- Retry DLQ Jobs

---

## Documentation

The `docs` folder contains:

- Architecture Diagram
- ER Diagram
- API Documentation
- Design Decisions

---

# Tech Stack

### Backend

- Node.js
- Express.js
- Prisma ORM

### Database

- PostgreSQL

### Frontend

- React
- Vite

### Real-Time Communication

- WebSockets

### Containerization

- Docker
- Docker Compose

---

# Setup Instructions

## Prerequisites

Install the following software:

- Node.js 20+
- PostgreSQL 14+
- Docker (optional)

---

# Option 1: Run with Docker (Recommended)

Start everything using Docker:

```bash
docker compose up --build
docker compose ps
docker compose exec api npx prisma db push
docker compose up -d
```

This starts:

- PostgreSQL
- API Server
- Worker
- React Dashboard

Dashboard:

```
http://localhost:5173
```

API:

```
http://localhost:4000
```

---

## Scale Workers

Run multiple workers:

```bash
docker compose up --build --scale worker=3
```

This allows several workers to process jobs concurrently.

---

# Option 2: Manual Setup

## Step 1: Create Database

```bash
createdb job_scheduler
```

---

## Step 2: Configure Environment Variables

Each service contains an `.env` file.

Copy it:

### API

```bash
cd api

cp .env .env
```

### Worker

```bash
cd worker

cp .env .env
```

### Frontend

```bash
cd frontend

cp .env.env
```

---

## Database Configuration

> **Important**
>
> This project was developed using my local PostgreSQL setup.
> Before running the project, replace the database credentials inside the `.env` files with your own PostgreSQL username and password.

Example:

```env
DATABASE_URL="postgresql://YOUR_USERNAME:YOUR_PASSWORD@localhost:5432/job_scheduler"
```

Example:

```env
DATABASE_URL="postgresql://postgres:password@localhost:5432/job_scheduler"
```

Replace:

- `YOUR_USERNAME`
- `YOUR_PASSWORD`

with your own PostgreSQL credentials.

---

# Step 3: Start API

```bash
cd api

npm install

npx prisma migrate dev --name init

npm run dev
```

API runs at

```
http://localhost:4000
```

---

# Step 4: Start Worker

Open another terminal.

```bash
cd worker

npm install

npx prisma generate

npm start
```

You can run multiple worker instances if needed.

---

# Step 5: Start Frontend

Open another terminal.

```bash
cd frontend

npm install

npm run dev
```

Frontend runs at

```
http://localhost:5173
```

---
# Register
- Write your name
- Email
- Password : 
Minimum 8 characters
At least 1 uppercase letter (A–Z)
At least 1 lowercase letter (a–z)
At least 1 number (0–9)
At least 1 special character (@, #, $, !, %, etc.)

# Creating Your First Job

1. Open the dashboard.

2. Register/Login.

3. Create an Organization.

4. Create a Project.

5. Create a Queue.

6. Open **Job Explorer**.

7. Submit a Job.

Watch the job move through the pipeline:

```
Pending
    ↓
Running
    ↓
Completed
```

If execution fails:

```
Pending
    ↓
Running
    ↓
Failed
    ↓
Retry
    ↓
Completed
```

If all retries fail:

```
Dead Letter Queue
```

---
# Example:
Username: us@example.com
Password: Upasana@2004

# Submit Jobs Using API

Example:

```bash
curl -X POST http://localhost:4000/projects/<projectId>/queues/<queueId>/jobs \
-H "x-api-key: <project-api-key>" \
-H "Content-Type: application/json" \
-d '{
      "type":"email.send",
      "payload":{
        "to":"user@example.com"
      },
      "delaySeconds":30
}'
```

Job handlers are located in

```text
worker/src/handlers/registry.js
```

---

# Supported Job Types

## Immediate Job

Runs immediately.

Example:

- Send Welcome Email

---

## Delayed Job

Runs after a delay.

Example:

- Send Reminder after 30 seconds

---

## Scheduled Job

Runs at a specific date and time.

Example:

- Generate Daily Report

---

## Recurring Job

Runs repeatedly using Cron.

Example:

- Daily Backup

---

## Batch Jobs

Submit multiple jobs in one request.

Example:

- Send notifications to 1000 users

---

# Running Tests

```bash
cd api

docker compose up -d postgres

npx prisma migrate deploy

npm test
```

The concurrency test verifies that even with multiple workers running simultaneously, every job is claimed exactly once.

---

# How Concurrency Works

Workers safely claim jobs using PostgreSQL:

```sql
SELECT ...
FOR UPDATE SKIP LOCKED
```

This guarantees:

- No duplicate execution
- Atomic job claiming
- High concurrency
- Reliable processing

---

# Features

- User Authentication
- Organization Management
- Project Management
- Queue Management
- Queue Priority
- Pause / Resume Queue
- Retry Policies
- Immediate Jobs
- Delayed Jobs
- Scheduled Jobs
- Recurring Jobs
- Batch Jobs
- Concurrent Workers
- Worker Heartbeats
- Graceful Shutdown
- Dead Letter Queue (DLQ)
- Manual Retry
- Job Execution History
- Queue Statistics
- Throughput Metrics
- WebSocket Dashboard
- PostgreSQL Advisory Lock Scheduling
- Job Dependencies

---

# Future Improvements

- Rate Limiting
- Queue Sharding
- Role-Based Access Control (RBAC)
- AI-generated Failure Summaries

More details are available in:

```
docs/DESIGN_DECISIONS.md
```

---

# Documentation

Detailed documentation is available in the `docs` folder.

- `ARCHITECTURE.png`
- `ER DIAGRAM.png`
- `API_Doc.md`
- `DESIGN_DECISIONS.md`

---

# Summary

This project demonstrates how modern distributed systems process background jobs reliably.

The API receives job requests, PostgreSQL coordinates execution, multiple workers process jobs concurrently using row-level locking (`FOR UPDATE SKIP LOCKED`), and the React dashboard provides real-time monitoring of the entire system.
