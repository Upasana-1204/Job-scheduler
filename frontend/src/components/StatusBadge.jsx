import React from "react";

export default function StatusBadge({ status }) {
  const cls = "badge-" + String(status || "").toLowerCase();
  return <span className={`badge ${cls}`}>{status}</span>;
}
