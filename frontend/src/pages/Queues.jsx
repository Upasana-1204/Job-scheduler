import React, { useEffect, useState } from "react";
import { api } from "../lib/api";
import { useProject } from "../lib/ProjectContext";

export default function Queues() {
  const { projectId } = useProject();
  const [queues, setQueues] = useState([]);
  const [stats, setStats] = useState({});
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", priority: 0, maxConcurrency: 5 });
  const [error, setError] = useState(null);

  async function load() {
    if (!projectId) return;
    const res = await api.listQueues(projectId);
    setQueues(res.data);
    const statPairs = await Promise.all(
      res.data.map((q) => api.queueStats(projectId, q.id).then((s) => [q.id, s.data]).catch(() => [q.id, null]))
    );
    setStats(Object.fromEntries(statPairs));
  }

  useEffect(() => { load(); }, [projectId]);

  async function toggle(queue) {
    if (queue.isPaused) await api.resumeQueue(projectId, queue.id);
    else await api.pauseQueue(projectId, queue.id);
    load();
  }

  async function createQueue(e) {
    e.preventDefault();
    setError(null);
    try {
      await api.createQueue(projectId, {
        name: form.name,
        priority: Number(form.priority),
        maxConcurrency: Number(form.maxConcurrency),
      });
      setForm({ name: "", priority: 0, maxConcurrency: 5 });
      setShowForm(false);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <h1 className="page-title">Queues</h1>
      <div className="page-sub">Configure priority, concurrency, and pause state per queue</div>

      <div className="toolbar">
        <div className="spacer" />
        <button className="primary" onClick={() => setShowForm((v) => !v)}>+ New queue</button>
      </div>

      {showForm && (
        <div className="card" style={{ marginBottom: 18 }}>
          <form onSubmit={createQueue} className="grid grid-4" style={{ alignItems: "end" }}>
            <div className="field" style={{ margin: 0 }}>
              <label>Name</label>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </div>
            <div className="field" style={{ margin: 0 }}>
              <label>Priority</label>
              <input type="number" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} />
            </div>
            <div className="field" style={{ margin: 0 }}>
              <label>Max concurrency</label>
              <input type="number" value={form.maxConcurrency} onChange={(e) => setForm({ ...form, maxConcurrency: e.target.value })} />
            </div>
            <button type="submit" className="primary">Create</button>
          </form>
          {error && <div className="error-text">{error}</div>}
        </div>
      )}

      <div className="card" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr>
              <th>Queue</th>
              <th>Priority</th>
              <th>Concurrency</th>
              <th>Pending</th>
              <th>Running</th>
              <th>Completed</th>
              <th>Failed</th>
              <th>State</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {queues.map((q) => {
              const c = stats[q.id]?.counts || {};
              return (
                <tr key={q.id}>
                  <td>{q.name}</td>
                  <td>{q.priority}</td>
                  <td>{q.maxConcurrency}</td>
                  <td>{c.PENDING || 0}</td>
                  <td>{c.RUNNING || 0}</td>
                  <td>{c.COMPLETED || 0}</td>
                  <td>{(c.FAILED || 0) + (c.DEAD || 0)}</td>
                  <td>
                    <span className={"badge " + (q.isPaused ? "badge-dead" : "badge-completed")}>
                      {q.isPaused ? "PAUSED" : "ACTIVE"}
                    </span>
                  </td>
                  <td><button onClick={() => toggle(q)}>{q.isPaused ? "Resume" : "Pause"}</button></td>
                </tr>
              );
            })}
            {queues.length === 0 && (
              <tr><td colSpan={9} style={{ color: "var(--text-muted)", textAlign: "center", padding: 24 }}>No queues yet — create one above.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
