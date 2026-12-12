import { Link } from "react-router-dom";
import { AskBox } from "./AskBox";

// General heart-health questions, answered by a language model. No account needed.
export function AssistantPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-semibold sm:text-3xl">Ask a question</h1>
      <p className="mt-2 text-lg text-sub">
        General questions about heart health, for example what a measurement in the{" "}
        <Link to="/" className="link">
          calculator
        </Link>{" "}
        means.
      </p>
      <div className="mt-4 rounded border border-line bg-wash p-4 text-sm">
        <p className="font-semibold">General education from a language model. Not medical advice.</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Answers are written by a language model (OpenAI gpt-4o-mini), not by a doctor. They can be wrong.</li>
          <li>It explains general facts about heart health. It does not diagnose and does not recommend treatment.</li>
          <li>
            If you are signed in, it is told your latest saved result from the calculator. It sees nothing else about
            you. If you are not signed in, it knows nothing about you.
          </li>
          <li>Each question is answered on its own. It does not remember earlier questions.</li>
          <li>For anything about your own health, talk to a doctor. In an emergency, call your local emergency number.</li>
        </ul>
      </div>

      <div className="mt-6">
        <AskBox
          starters={["What is coronary heart disease?", "What do the two blood pressure numbers mean?", "What is a 10-year risk?"]}
        />
      </div>
    </div>
  );
}
