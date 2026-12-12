import { lazy, Suspense } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { CalculatorPage } from "./components/CalculatorPage";
import { MethodsPage } from "./components/MethodsPage";
import { HistoryPage } from "./components/HistoryPage";
import { AssistantPage } from "./components/AssistantPage";
import { SignInPage } from "./components/SignInPage";
import { SignUpPage } from "./components/SignUpPage";
import { Navigation } from "./components/Navigation";
import { Footer } from "./components/Footer";
import { useAuth } from "./hooks/useAuth";

// The results page carries every fold score, so it loads only when opened.
const ResultsPage = lazy(() => import("./components/results/ResultsPage").then((m) => ({ default: m.ResultsPage })));

// The only page that needs an account: saved history.
function ProtectedRoute({ children }) {
  const { user } = useAuth();
  return user ? children : <Navigate to="/login" replace />;
}

// Sign-in and sign-up are pointless when already signed in.
function SignedOutRoute({ children }) {
  const { user } = useAuth();
  return user ? <Navigate to="/" replace /> : children;
}

function App() {
  return (
    <AuthProvider>
      <Router>
        <div className="flex min-h-screen flex-col">
          <Navigation />
          <main className="flex-1">
            <Routes>
              {/* The calculator is the home page and needs no account. */}
              <Route path="/" element={<CalculatorPage />} />
              <Route path="/results" element={<Suspense fallback={null}><ResultsPage /></Suspense>} />
              <Route path="/methods" element={<MethodsPage />} />
              <Route path="/assistant" element={<AssistantPage />} />
              <Route path="/login" element={<SignedOutRoute><SignInPage /></SignedOutRoute>} />
              <Route path="/signup" element={<SignedOutRoute><SignUpPage /></SignedOutRoute>} />
              <Route path="/history" element={<ProtectedRoute><HistoryPage /></ProtectedRoute>} />
              {/* Old addresses (/home, /dashboard, /analyze) and typos go to the calculator. */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
          <Footer />
        </div>
      </Router>
    </AuthProvider>
  );
}

export default App;
