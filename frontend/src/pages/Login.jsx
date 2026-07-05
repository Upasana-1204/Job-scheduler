import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [mode, setMode] = useState("login");
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  async function submit(e) {
    e.preventDefault();
    setError(null);
    try {
      const fn = mode === "login" ? api.login(email, password) : api.signup(email, password, name);
      const res = await fn;
      localStorage.setItem("accessToken", res.accessToken);
      navigate("/");
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="login-wrap">
      <div className="card login-card">
        <div className="sidebar-logo" style={{ marginBottom: 4 }}>scheduler<span style={{ color: "var(--accent-ok)" }}>.ops</span></div>
        <div className="page-sub">{mode === "login" ? "Sign in to your account" : "Create an account"}</div>
        <form onSubmit={submit}>
          {mode === "signup" && (
            <div className="field">
              <label>Name</label>
              <input value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
          )}
          <div className="field">
            <label>Email</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="field">
            <label>Password</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          {error && <div className="error-text">{error}</div>}
          <button type="submit" className="primary" style={{ width: "100%", marginTop: 6 }}>
            {mode === "login" ? "Sign in" : "Create account"}
          </button>
        </form>
        <div style={{ marginTop: 14, fontSize: 12.5, color: "var(--text-muted)" }}>
          {mode === "login" ? (
            <>No account? <a onClick={() => setMode("signup")} style={{ cursor: "pointer" }}>Sign up</a></>
          ) : (
            <>Already have an account? <a onClick={() => setMode("login")} style={{ cursor: "pointer" }}>Sign in</a></>
          )}
        </div>
      </div>
    </div>
  );
}
