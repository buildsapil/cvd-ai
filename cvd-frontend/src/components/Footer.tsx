import { Link } from "react-router-dom";
import { REPO_URL, REPORT_URL } from "@/lib/report";

export function Footer() {
  return (
    <footer className="mt-16 border-t border-line">
      <div className="mx-auto max-w-5xl px-4 py-6 text-sm text-sub">
        <p>
          CVD-AI is a research project. It is not a medical device and does not give medical advice.
        </p>
        <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
          <Link to="/results" className="link">
            Model results
          </Link>
          <Link to="/methods" className="link">
            Methods
          </Link>
          <a href={REPORT_URL} className="link">
            Technical report
          </a>
          <a href={REPO_URL} className="link">
            Source code on GitHub
          </a>
        </p>
      </div>
    </footer>
  );
}
