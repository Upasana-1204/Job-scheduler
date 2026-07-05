import React, { useState } from "react";
import { useProject } from "../lib/ProjectContext";

// Shown instead of the dashboard whenever the signed-in user has no
// project to work in yet — either a brand-new account, or one whose
// only project was deleted. Without this screen there was no way to
// get out of the empty "Project not found" state from Queues.jsx.
export default function Setup() {
  const { orgs, createOrg, createProject } = useProject();
  const [orgName, setOrgName] = useState("");
  const [projectName, setProjectName] = useState("");
  const [selectedOrgId, setSelectedOrgId] = useState(orgs[0]?.id || "");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const hasOrg = orgs.length > 0;

  async function submit(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      let orgId = selectedOrgId;
      if (!hasOrg) {
        const org = await createOrg(orgName.trim());
        orgId = org.id;
      }
      await createProject(projectName.trim(), orgId);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <div className="card login-card">
        <div className="sidebar-logo" style={{ marginBottom: 4 }}>
          scheduler<span style={{ color: "var(--accent-ok)" }}>.ops</span>
        </div>
        <div className="page-sub">
          {hasOrg ? "Create your first project" : "Set up your organization"}
        </div>

        <form onSubmit={submit}>
          {!hasOrg && (
            <div className="field">
              <label>Organization name</label>
              <input
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="Acme Inc."
                required
              />
            </div>
          )}

          {hasOrg && orgs.length > 1 && (
            <div className="field">
              <label>Organization</label>
              <select value={selectedOrgId} onChange={(e) => setSelectedOrgId(e.target.value)}>
                {orgs.map((o) => (
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </select>
            </div>
          )}

          <div className="field">
            <label>Project name</label>
            <input
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="email-service"
              required
            />
          </div>

          {error && <div className="error-text">{error}</div>}

          <button type="submit" className="primary" style={{ width: "100%", marginTop: 6 }} disabled={busy}>
            {busy ? "Creating..." : "Create project"}
          </button>
        </form>

        <div style={{ marginTop: 14, fontSize: 12.5, color: "var(--text-muted)" }}>
          Projects own queues, jobs, and workers. You can create more later from the sidebar.
        </div>
      </div>
    </div>
  );
}
