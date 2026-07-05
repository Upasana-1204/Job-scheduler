import React, { useEffect, useState } from "react";
import { api } from "../lib/api";
import { useProject } from "../lib/ProjectContext";
import StatusBadge from "../components/StatusBadge";

export default function Jobs() {
  const { projectId } = useProject();
  const [queues, setQueues] = useState([]);
  const [queueId, setQueueId] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [jobs, setJobs] = useState({ data: [], pagination: {} });
  const [selected, setSelected] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ type: "email.send", payload: "{}", delaySeconds: "" });
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!projectId) return;
    api.listQueues(projectId).then((res) => {
      setQueues(res.data);
      if (res.data.length && !queueId) setQueueId(res.data[0].id);
    });
  }, [projectId]);

  async function load() {
    if (!projectId || !queueId) return;
    const params = { page, limit: 20 };
    if (status) params.status = status;
    const res = await api.listJobs(projectId, queueId, params);
    setJobs(res);
  }

  useEffect(() => { load(); }, [projectId, queueId, status, page]);

  async function viewJob(job) {
    const res = await api.getJob(projectId, queueId, job.id);
    setSelected(res.data);
  }

  async function submitJob(e) {
    e.preventDefault();
    setError(null);
    try {
      let payload;
      try { payload = JSON.parse(form.payload || "{}"); } catch { throw new Error("Payload must be valid JSON"); }
      await api.createJob(projectId, queueId, {
        type: form.type,
        payload,
        ...(form.delaySeconds ? { delaySeconds: Number(form.delaySeconds) } : {}),
      });
      setShowForm(false);
      setForm({ type: "email.send", payload: "{}", delaySeconds: "" });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <h1 className="page-title">Job explorer</h1>
      <div className="page-sub">Inspect, filter, and submit jobs</div>

      <div className="toolbar">
        <select value={queueId} onChange={(e) => { setQueueId(e.target.value); setPage(1); }} style={{ width: 200 }}>
          {queues.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}
        </select>
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} style={{ width: 160 }}>
          <option value="">All statuses</option>
          {["PENDING", "SCHEDULED", "CLAIMED", "RUNNING", "COMPLETED", "FAILED", "DEAD"].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <div className="spacer" />
        <button className="primary" onClick={() => setShowForm((v) => !v)}>+ Submit job</button>
      </div>

      {showForm && (
        <div className="card" style={{ marginBottom: 18 }}>
          <form onSubmit={submitJob} className="grid grid-4" style={{ alignItems: "end" }}>
            <div className="field" style={{ margin: 0 }}>
              <label>Job type</label>
              <input value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} />
            </div>
            <div className="field" style={{ margin: 0, gridColumn: "span 2" }}>
              <label>Payload (JSON)</label>
              <input value={form.payload} onChange={(e) => setForm({ ...form, payload: e.target.value })} />
            </div>
            <div className="field" style={{ margin: 0 }}>
              <label>Delay (seconds, optional)</label>
              <input type="number" value={form.delaySeconds} onChange={(e) => setForm({ ...form, delaySeconds: e.target.value })} />
            </div>
            <button type="submit" className="primary">Submit</button>
          </form>
          {error && <div className="error-text">{error}</div>}
        </div>
      )}

      <div className="card" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr>
              <th>Job ID</th><th>Type</th><th>Status</th><th>Attempts</th><th>Run at</th><th></th>
            </tr>
          </thead>
          <tbody>
            {jobs.data.map((j) => (
              <tr key={j.id}>
                <td className="job-id">{j.id.slice(0, 8)}</td>
                <td>{j.type}</td>
                <td><StatusBadge status={j.status} /></td>
                <td>{j.attemptCount}/{j.maxAttempts}</td>
                <td>{new Date(j.runAt).toLocaleString()}</td>
                <td><button onClick={() => viewJob(j)}>Inspect</button></td>
              </tr>
            ))}
            {jobs.data.length === 0 && (
              <tr><td colSpan={6} style={{ color: "var(--text-muted)", textAlign: "center", padding: 24 }}>No jobs match this filter.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {jobs.pagination && jobs.pagination.totalPages > 1 && (
        <div className="toolbar" style={{ marginTop: 12 }}>
          <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</button>
          <span style={{ color: "var(--text-muted)", fontSize: 13 }}>Page {page} of {jobs.pagination.totalPages}</span>
          <button disabled={page >= jobs.pagination.totalPages} onClick={() => setPage((p) => p + 1)}>Next</button>
        </div>
      )}

      {selected && (
        <div className="card" style={{ marginTop: 20 }}>
          <div className="toolbar">
            <div className="stat-label" style={{ marginBottom: 0 }}>Job {selected.id}</div>
            <div className="spacer" />
            <button onClick={() => setSelected(null)}>Close</button>
          </div>
          <p><strong>Status:</strong> <StatusBadge status={selected.status} /> &nbsp; <strong>Type:</strong> {selected.type}</p>
          {selected.lastError && <p style={{ color: "var(--accent-danger)" }}>Last error: {selected.lastError}</p>}
          <h4>Execution history</h4>
          <table>
            <thead><tr><th>Attempt</th><th>Status</th><th>Started</th><th>Duration</th><th>Error</th></tr></thead>
            <tbody>
              {(selected.executions || []).map((ex) => (
                <tr key={ex.id}>
                  <td>{ex.attemptNumber}</td>
                  <td><StatusBadge status={ex.status} /></td>
                  <td>{new Date(ex.startedAt).toLocaleTimeString()}</td>
                  <td>{ex.durationMs ? `${ex.durationMs}ms` : "—"}</td>
                  <td style={{ color: "var(--accent-danger)" }}>{ex.errorMessage || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
