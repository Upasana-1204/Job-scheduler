const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:4000";

function getToken() {
  return localStorage.getItem("accessToken");
}

async function request(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
      ...(options.headers || {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `Request failed: ${res.status}`);
  return data;
}

export const api = {
  login: (email, password) => request("/auth/login", { method: "POST", body: { email, password } }),
  signup: (email, password, name) => request("/auth/signup", { method: "POST", body: { email, password, name } }),

  listOrgs: () => request("/orgs"),
  createOrg: (name) => request("/orgs", { method: "POST", body: { name } }),

  listProjects: () => request("/projects"),
  createProject: (name, orgId) => request("/projects", { method: "POST", body: { name, orgId } }),

  listQueues: (projectId) => request(`/projects/${projectId}/queues`),
  createQueue: (projectId, body) => request(`/projects/${projectId}/queues`, { method: "POST", body }),
  pauseQueue: (projectId, queueId) => request(`/projects/${projectId}/queues/${queueId}/pause`, { method: "POST" }),
  resumeQueue: (projectId, queueId) => request(`/projects/${projectId}/queues/${queueId}/resume`, { method: "POST" }),
  queueStats: (projectId, queueId) => request(`/projects/${projectId}/queues/${queueId}/stats`),

  listJobs: (projectId, queueId, params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/projects/${projectId}/queues/${queueId}/jobs?${qs}`);
  },
  getJob: (projectId, queueId, jobId) => request(`/projects/${projectId}/queues/${queueId}/jobs/${jobId}`),
  createJob: (projectId, queueId, body) =>
    request(`/projects/${projectId}/queues/${queueId}/jobs`, { method: "POST", body }),

  listWorkers: () => request("/workers"),
  overview: () => request("/metrics/overview"),
  throughput: () => request("/metrics/throughput"),

  listDlq: (projectId) => request(`/projects/${projectId}/dlq`),
  retryDlq: (projectId, dlqId) => request(`/projects/${projectId}/dlq/${dlqId}/retry`, { method: "POST" }),
};

export function wsUrl() {
  return BASE_URL.replace(/^http/, "ws") + "/ws";
}
