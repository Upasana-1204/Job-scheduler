import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { api } from "./api";

const Ctx = createContext(null);

export function ProjectProvider({ children }) {
  const [orgs, setOrgs] = useState([]);
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectIdState] = useState(localStorage.getItem("projectId") || null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [orgsRes, projectsRes] = await Promise.all([api.listOrgs(), api.listProjects()]);
      setOrgs(orgsRes.data);
      setProjects(projectsRes.data);

      // The previously-selected project may no longer exist (deleted,
      // database reset, or it belongs to a different account) — never
      // trust a cached id blindly, always reconcile against the live list.
      const stillValid = projectsRes.data.some((p) => p.id === projectId);
      if (!stillValid) {
        const fallback = projectsRes.data[0]?.id || null;
        setProjectIdState(fallback);
        if (fallback) localStorage.setItem("projectId", fallback);
        else localStorage.removeItem("projectId");
      }
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  function selectProject(id) {
    setProjectIdState(id);
    if (id) localStorage.setItem("projectId", id);
    else localStorage.removeItem("projectId");
  }

  async function createOrg(name) {
    const res = await api.createOrg(name);
    setOrgs((prev) => [...prev, res.data]);
    return res.data;
  }

  async function createProject(name, orgId) {
    const res = await api.createProject(name, orgId);
    setProjects((prev) => [...prev, res.data]);
    selectProject(res.data.id);
    return res.data;
  }

  return (
    <Ctx.Provider
      value={{
        orgs,
        projects,
        projectId,
        loading,
        selectProject,
        createOrg,
        createProject,
        refreshProjects: refresh,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useProject() {
  return useContext(Ctx);
}
