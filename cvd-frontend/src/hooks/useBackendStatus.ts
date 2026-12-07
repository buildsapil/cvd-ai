import { useEffect, useState } from "react";

export type BackendStatus = "checking" | "up" | "down";

const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/, "");

// One health check per page load, shared by every component that asks.
// The backend runs accounts, saved history and the assistant. The calculator
// does not need it. When it is offline, the links to those pages are hidden
// so nobody is sent to a page that cannot work.
let check: Promise<boolean> | null = null;
const backendIsUp = () => {
  check ??= fetch(`${API_URL}/api/health`)
    .then((response) => response.ok)
    .catch(() => false);
  return check;
};

export function useBackendStatus(): BackendStatus {
  const [status, setStatus] = useState<BackendStatus>("checking");
  useEffect(() => {
    let active = true;
    backendIsUp().then((up) => active && setStatus(up ? "up" : "down"));
    return () => {
      active = false;
    };
  }, []);
  return status;
}
