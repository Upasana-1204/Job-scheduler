import React, { useEffect, useState } from "react";
import { api } from "../lib/api";
import { useProject } from "../lib/ProjectContext";

export default function Dlq() {
  const { projectId } = useProject();
  const [rows, setRows] = useState([]);

  async function load() {
    if (!projectId) return;
    const res = await api.listDlq(projectId);
    setRows(res.data);
  }

  useEffect(() => { load(); }, [projectId]);

  async function retry(id) {
    await api.retryDlq(projectId, id);
    load();
  }

  return (
    <div>
      <h1 className="page-title">Dead letter queue</h1>
      <div className="page-sub">Jobs that exhausted every retry attempt — inspect the final error and re-enqueue if fixed</div>

      <div className="card" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr><th>Job</th><th>Queue</th><th>Attempts</th><th>Final error</th><th>Moved at</th><th></th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="job-id">{r.jobId.slice(0, 8)}</td>
                <td>{r.job?.queue?.name}</td>
                <td>{r.attemptCount}</td>
                <td style={{ color: "var(--accent-danger)", maxWidth: 320 }}>{r.finalError}</td>
                <td>{new Date(r.movedAt).toLocaleString()}</td>
                <td><button className="primary" onClick={() => retry(r.id)}>Retry</button></td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={6} style={{ color: "var(--text-muted)", textAlign: "center", padding: 24 }}>Nothing in the dead letter queue. 🎉</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
