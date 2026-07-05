import React, { useEffect, useState } from "react";
import { api } from "../lib/api";

export default function Workers() {
  const [workers, setWorkers] = useState([]);

  async function load() {
    const res = await api.listWorkers();
    setWorkers(res.data);
  }

  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);

  return (
    <div>
      <h1 className="page-title">Workers</h1>
      <div className="page-sub">Live worker fleet — a stale heartbeat (&gt;30s) marks a worker offline</div>

      <div className="card" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr><th></th><th>Worker</th><th>Host</th><th>PID</th><th>Status</th><th>Active jobs</th><th>Last seen</th></tr>
          </thead>
          <tbody>
            {workers.map((w) => (
              <tr key={w.id}>
                <td><span className={`pulse-dot ${w.effectiveStatus === "OFFLINE" ? "offline" : "online"}`} /></td>
                <td className="job-id">{w.id.slice(0, 8)}</td>
                <td>{w.hostname}</td>
                <td>{w.pid}</td>
                <td><span className={"badge " + (w.effectiveStatus === "OFFLINE" ? "badge-dead" : w.effectiveStatus === "BUSY" ? "badge-running" : "badge-completed")}>{w.effectiveStatus}</span></td>
                <td>{w._count?.jobs ?? 0}</td>
                <td>{new Date(w.lastSeenAt).toLocaleTimeString()}</td>
              </tr>
            ))}
            {workers.length === 0 && (
              <tr><td colSpan={7} style={{ color: "var(--text-muted)", textAlign: "center", padding: 24 }}>No workers have registered yet. Start one with `npm start` in /worker.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
