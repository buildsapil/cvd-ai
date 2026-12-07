import { useEffect, useState } from "react";

// What the backend can do right now.
// accounts: sign-in and saved history (needs its database).
// assistant: the question page (needs its OpenAI key).
export interface BackendStatus {
  checking: boolean;
  accounts: boolean;
  assistant: boolean;
}

const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/, "");
const OFFLINE = { accounts: false, assistant: false };

// One health check per page load, shared by every component that asks.
// The calculator does not need the backend. Links to the pages that do are
// only shown for the parts that work, so nobody is sent to a page that cannot.
let check: Promise<{ accounts: boolean; assistant: boolean }> | null = null;
const askBackend = () => {
  check ??= fetch(`${API_URL}/api/health`)
    .then(async (response) => {
      if (!response.ok) return OFFLINE;
      const body = await response.json().catch(() => ({}));
      // An older backend does not report its parts. If it answers, assume both work.
      return {
        accounts: body.features?.accounts ?? true,
        assistant: body.features?.assistant ?? true,
      };
    })
    .catch(() => OFFLINE);
  return check;
};

export function useBackendStatus(): BackendStatus {
  const [status, setStatus] = useState<BackendStatus>({ checking: true, ...OFFLINE });
  useEffect(() => {
    let active = true;
    askBackend().then((parts) => active && setStatus({ checking: false, ...parts }));
    return () => {
      active = false;
    };
  }, []);
  return status;
}
