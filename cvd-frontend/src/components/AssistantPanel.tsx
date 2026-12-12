import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { AskBox } from "./AskBox";
import type { AskContext } from "./AskBox";

const GENERAL_STARTERS = ["What do the two blood pressure numbers mean?", "What is BMI?", "What is a 10-year risk?"];
const RESULT_STARTERS = [
  "Explain this result in plain words",
  "Why do the two numbers differ?",
  "Which of my values matter most?",
];

// The assistant beside the calculator. One conversation per page visit. Once a
// result is on screen, its two risk numbers are sent with each question.
export function AssistantPanel({ context }: { context?: AskContext }) {
  const { user } = useAuth();

  const whatIsSent = context
    ? "It is told the two risk numbers on screen and nothing else about you."
    : user
      ? "It is told your latest saved result and nothing else about you."
      : "It is told nothing about you.";

  return (
    <section
      id="assistant"
      aria-labelledby="assistant-title"
      className="scroll-mt-4 overflow-hidden rounded border border-accent/25 bg-white"
    >
      <div className="border-b border-accent/15 bg-accent-wash px-5 py-3">
        <h2 id="assistant-title" className="flex items-center gap-2 font-semibold text-accent-dark">
          <svg viewBox="0 0 20 20" aria-hidden="true" className="h-4 w-4 fill-none stroke-current" strokeWidth="1.6">
            <path d="M3.5 4.5h13v8.5h-7l-3.5 3v-3h-2.5z" strokeLinejoin="round" />
          </svg>
          AI assistant
          <span className="font-normal text-sub">· language model</span>
        </h2>
        <p className="mt-1 text-sm text-ink">
          {context
            ? "Ask what your result means, or any general question about the measurements."
            : "Ask about any measurement in the form. Once you calculate, it can also explain your result."}
        </p>
      </div>

      <div className="px-5 pb-5 pt-4">
        <p className="mb-4 text-xs leading-relaxed text-sub">
          Answered by a language model (OpenAI gpt-4o-mini), not a doctor. General information only. It can be wrong
          and does not give medical advice. {whatIsSent} It does not remember earlier questions.{" "}
          <Link to="/assistant" className="underline underline-offset-2 hover:text-ink">
            More about the assistant
          </Link>
        </p>
        <AskBox
          context={context}
          starters={context ? RESULT_STARTERS : GENERAL_STARTERS}
          placeholder={context ? "For example: what is coronary heart disease?" : "For example: what is cholesterol?"}
          listClassName="max-h-[45vh] lg:max-h-[min(24rem,45vh)]"
        />
      </div>
    </section>
  );
}
