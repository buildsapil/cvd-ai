import { NavLink, Link, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useBackendStatus } from "../hooks/useBackendStatus";

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `py-1 ${isActive ? "text-ink font-semibold border-b-2 border-accent" : "text-sub hover:text-ink"}`;

export function Navigation() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  // Accounts and the assistant need the backend. Their links only show when it answers.
  const backendUp = useBackendStatus() === "up";

  const handleSignOut = async () => {
    await logout();
    navigate("/");
  };

  return (
    <header className="border-b border-line">
      <nav
        aria-label="Main"
        className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3"
      >
        <Link to="/" className="mr-auto text-lg font-semibold text-ink">
          CVD-AI
        </Link>
        <NavLink to="/" end className={linkClass}>
          Calculator
        </NavLink>
        <NavLink to="/methods" className={linkClass}>
          How it was tested
        </NavLink>
        {backendUp && (
          <NavLink to="/assistant" className={linkClass}>
            Ask a question
          </NavLink>
        )}
        {!backendUp ? null : user ? (
          <>
            <NavLink to="/history" className={linkClass}>
              History
            </NavLink>
            <button type="button" onClick={handleSignOut} className="py-1 text-sub hover:text-ink">
              Sign out
            </button>
          </>
        ) : (
          <NavLink to="/login" className={linkClass}>
            Sign in
          </NavLink>
        )}
      </nav>
    </header>
  );
}
