// Where the Express backend lives (accounts, saved history, assistant).
// It is a public address, not a secret, so the production value is kept here in the code.
// Set VITE_BACKEND_URL to use another backend.
//
// Note: this used to be read from VITE_API_URL. That variable on Vercel still
// holds the old Railway address, which no longer exists, so it is not read any more.
const PRODUCTION_BACKEND = "https://cvd-ai-backend.onrender.com";
const LOCAL_BACKEND = "http://localhost:8000";

export const BACKEND_URL = (
  import.meta.env.VITE_BACKEND_URL || (import.meta.env.PROD ? PRODUCTION_BACKEND : LOCAL_BACKEND)
).replace(/\/$/, "");
