import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Shell from "./components/Shell.jsx";
import Login from "./pages/Login.jsx";
import Overview from "./pages/Overview.jsx";
import Queues from "./pages/Queues.jsx";
import Jobs from "./pages/Jobs.jsx";
import Workers from "./pages/Workers.jsx";
import Dlq from "./pages/Dlq.jsx";
import { ProjectProvider } from "./lib/ProjectContext.jsx";

function RequireAuth({ children }) {
  const token = localStorage.getItem("accessToken");
  return token ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          path="/"
          element={
            <RequireAuth>
              <ProjectProvider>
                <Shell />
              </ProjectProvider>
            </RequireAuth>
          }
        >
          <Route index element={<Overview />} />
          <Route path="queues" element={<Queues />} />
          <Route path="jobs" element={<Jobs />} />
          <Route path="workers" element={<Workers />} />
          <Route path="dlq" element={<Dlq />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
