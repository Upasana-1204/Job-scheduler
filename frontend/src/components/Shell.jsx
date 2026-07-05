import React, { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useProject } from "../lib/ProjectContext";
import Setup from "../pages/Setup.jsx";

const links = [
  { to: "/", label: "Overview", end: true },
  { to: "/queues", label: "Queues" },
  { to: "/jobs", label: "Job Explorer" },
  { to: "/workers", label: "Workers" },
  { to: "/dlq", label: "Dead Letter Queue" },
];

export default function Shell() {
  const navigate = useNavigate();
  const { projects, projectId, selectProject, loading } = useProject();
  const [creating, setCreating] = useState(false);

  function logout() {
    localStorage.removeItem("accessToken");
    localStorage.removeItem("projectId");
    navigate("/login");
  }

  if (loading) {
    return <div className="login-wrap"><div className="page-sub">Loading...</div></div>;
  }

  // No project exists for this account yet (fresh signup, or the
  // previously selected one was deleted) — block the dashboard behind
  // a one-time setup screen instead of silently failing everywhere.
  if (projects.length === 0 && !creating) {
    return <Setup />;
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-logo">scheduler<span>.ops</span></div>
        <div className="sidebar-sub">distributed job control</div>

        <div className="field" style={{ marginTop: 18 }}>
          <label>Project</label>
          <select value={projectId || ""} onChange={(e) => selectProject(e.target.value)}>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setCreating(true)}
            style={{ width: "100%", marginTop: 6, fontSize: 12 }}
          >
            + New project
          </button>
        </div>

        <nav style={{ marginTop: 18 }}>
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.end}
              className={({ isActive }) => "nav-link" + (isActive ? " active" : "")}
            >
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div style={{ marginTop: 40 }}>
          <button onClick={logout} style={{ width: "100%" }}>Sign out</button>
        </div>
      </aside>
      <main className="main">
        {creating ? <CreateProjectInline onDone={() => setCreating(false)} /> : <Outlet />}
      </main>
    </div>
  );
}

function CreateProjectInline({ onDone }) {
  const { orgs, createOrg, createProject } = useProject();
  const [orgName, setOrgName] = useState("");
  const [selectedOrgId, setSelectedOrgId] = useState(orgs[0]?.id || "");
  const [projectName, setProjectName] = useState("");
  const [error, setError] = useState(null);
  const hasOrg = orgs.length > 0;

  async function submit(e) {
    e.preventDefault();
    setError(null);
    try {
      let orgId = selectedOrgId;
      if (!hasOrg) {
        const org = await createOrg(orgName.trim());
        orgId = org.id;
      }
      await createProject(projectName.trim(), orgId);
      onDone();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <h1 className="page-title">New project</h1>
      <div className="page-sub">Projects own queues, jobs, and workers</div>
      <div className="card" style={{ maxWidth: 420 }}>
        <form onSubmit={submit}>
          {!hasOrg && (
            <div className="field">
              <label>Organization name</label>
              <input value={orgName} onChange={(e) => setOrgName(e.target.value)} required />
            </div>
          )}
          {hasOrg && orgs.length > 1 && (
            <div className="field">
              <label>Organization</label>
              <select value={selectedOrgId} onChange={(e) => setSelectedOrgId(e.target.value)}>
                {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </div>
          )}
          <div className="field">
            <label>Project name</label>
            <input value={projectName} onChange={(e) => setProjectName(e.target.value)} required />
          </div>
          {error && <div className="error-text">{error}</div>}
          <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
            <button type="submit" className="primary">Create</button>
            <button type="button" onClick={onDone}>Cancel</button>
          </div>
        </form>
      </div>
    </div>
  );
}
