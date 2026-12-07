import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

export function SignInPage() {
  const navigate = useNavigate();
  const { login, loading, error } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await login({ email, password });
      navigate("/");
    } catch {
      // The reason is in `error` from the auth context and is shown below.
    }
  };

  return (
    <div className="mx-auto max-w-sm px-4 py-10">
      <h1 className="text-2xl font-semibold">Sign in</h1>
      <p className="mt-2 text-sub">
        An account is only needed to save your results. The{" "}
        <Link to="/" className="link">
          calculator
        </Link>{" "}
        works without one.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="email" className="block font-medium">
            Email
          </label>
          <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="field-input mt-1" />
        </div>
        <div>
          <label htmlFor="password" className="block font-medium">
            Password
          </label>
          <input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="field-input mt-1" />
        </div>
        {error && (
          <p role="alert" className="text-bad">
            {error}
          </p>
        )}
        <button type="submit" className="btn w-full" disabled={loading}>
          {loading ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <p className="mt-6 text-sm">
        No account yet?{" "}
        <Link to="/signup" className="link">
          Create one
        </Link>
      </p>
    </div>
  );
}
