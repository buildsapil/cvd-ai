import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useBackendStatus } from "../hooks/useBackendStatus";

// Same password rule as the backend (cvd-backend/src/middleware/validation.ts), with a longer minimum.
const PASSWORD_RULE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

export function SignUpPage() {
  const navigate = useNavigate();
  const { register, loading, error } = useAuth();
  const backend = useBackendStatus();
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "", password: "", confirm: "" });
  const [problem, setProblem] = useState<string | null>(null);

  const set = (name: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [name]: e.target.value });

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (form.firstName.trim().length < 2 || form.lastName.trim().length < 2) {
      return setProblem("First and last name need at least 2 letters each.");
    }
    if (!PASSWORD_RULE.test(form.password)) {
      return setProblem("The password needs at least 8 characters, with a lowercase letter, an uppercase letter and a number.");
    }
    if (form.password !== form.confirm) {
      return setProblem("The two passwords do not match.");
    }
    setProblem(null);
    try {
      await register({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        password: form.password,
      });
      navigate("/");
    } catch {
      // The reason is in `error` from the auth context and is shown below.
    }
  };

  const field = (name: keyof typeof form, label: string, type: string, autoComplete: string) => (
    <div>
      <label htmlFor={name} className="block font-medium">
        {label}
      </label>
      <input id={name} type={type} autoComplete={autoComplete} required value={form[name]} onChange={set(name)} className="field-input mt-1" />
    </div>
  );

  return (
    <div className="mx-auto max-w-sm px-4 py-10">
      <h1 className="text-2xl font-semibold">Create an account</h1>
      <p className="mt-2 text-sub">
        An account saves your results so you can look at them later. This is a student project. Do not reuse an
        important password.
      </p>

      {!backend.checking && !backend.accounts && (
        <p role="alert" className="mt-4 rounded border border-line p-4 text-warn">
          Accounts are not available right now. The calculator works without one.
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          {field("firstName", "First name", "text", "given-name")}
          {field("lastName", "Last name", "text", "family-name")}
        </div>
        {field("email", "Email", "email", "email")}
        {field("password", "Password", "password", "new-password")}
        <p className="!mt-1 text-sm text-sub">At least 8 characters, with a lowercase letter, an uppercase letter and a number.</p>
        {field("confirm", "Repeat password", "password", "new-password")}
        {(problem || error) && (
          <p role="alert" className="text-bad">
            {problem || error}
          </p>
        )}
        <button type="submit" className="btn w-full" disabled={loading || (!backend.checking && !backend.accounts)}>
          {loading ? "Creating…" : "Create account"}
        </button>
      </form>

      <p className="mt-6 text-sm">
        Already have an account?{" "}
        <Link to="/login" className="link">
          Sign in
        </Link>
      </p>
    </div>
  );
}
