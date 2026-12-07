import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { getToken } from "@/services/api";
import { useBackendStatus } from "../hooks/useBackendStatus";

interface Message {
  from: "you" | "assistant";
  text: string;
}

const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/, "");

// A question box for general heart-health questions, answered by a language model.
// No account needed. For a signed-in user the server adds their latest saved risk from the calculator.
export function AssistantPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const backend = useBackendStatus();

  const handleAsk = async (event: FormEvent) => {
    event.preventDefault();
    const text = question.trim();
    if (!text || busy) return;

    setQuestion("");
    setError(null);
    setBusy(true);
    setMessages((current) => [...current, { from: "you", text }, { from: "assistant", text: "" }]);

    // The answer arrives in pieces. Each piece is added to the last message.
    const appendToAnswer = (piece: string) =>
      setMessages((current) => {
        const last = current[current.length - 1];
        return [...current.slice(0, -1), { ...last, text: last.text + piece }];
      });

    const token = getToken();
    try {
      const response = await fetch(`${API_URL}/api/ai/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ message: text }),
      });
      if (response.status === 429) {
        throw new Error("You have asked many questions in a short time. Please try again in a few minutes.");
      }
      if (!response.ok || !response.body) {
        throw new Error("The assistant is not available right now. Your question was not answered.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        appendToAnswer(decoder.decode(value, { stream: true }));
      }
    } catch (problem) {
      // Drop the empty answer and say what happened.
      setMessages((current) => (current[current.length - 1]?.text === "" ? current.slice(0, -1) : current));
      setError(
        problem instanceof Error && !(problem instanceof TypeError)
          ? problem.message
          : "The assistant is not available right now. Your question was not answered."
      );
    } finally {
      setBusy(false);
    }
  };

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
      {!backend.checking && !backend.assistant && (
        <p role="alert" className="mt-4 rounded border border-line p-4 text-warn">
          The assistant is offline right now. The calculator still works.
        </p>
      )}
      <div className="mt-3 rounded border border-line bg-wash p-4 text-sm">
        <p className="font-semibold">General education from a language model. Not medical advice.</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Answers are written by a language model (OpenAI gpt-4o-mini), not by a doctor. They can be wrong.</li>
          <li>It explains general facts about heart health. It does not diagnose and does not recommend treatment.</li>
          <li>
            If you are signed in, it is told your latest saved result from the calculator. It sees nothing else about
            you. If you are not signed in, it knows nothing about you.
          </li>
          <li>For anything about your own health, talk to a doctor. In an emergency, call your local emergency number.</li>
        </ul>
      </div>

      <div className="mt-6 space-y-4" aria-live="polite">
        {messages.map((message, index) => (
          <div key={index} className={message.from === "you" ? "border-l-2 border-accent pl-3" : "border-l-2 border-line pl-3"}>
            <p className="text-sm font-semibold text-sub">{message.from === "you" ? "You" : "Language model"}</p>
            <p className="whitespace-pre-wrap">{message.text || "…"}</p>
          </div>
        ))}
      </div>

      {error && (
        <p role="alert" className="mt-4 text-bad">
          {error}
        </p>
      )}

      <form onSubmit={handleAsk} className="mt-6">
        <label htmlFor="question" className="block font-medium">
          Your question
        </label>
        <div className="mt-1 flex gap-2">
          <input
            id="question"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="For example: what does systolic blood pressure mean?"
            maxLength={500}
            className="field-input"
          />
          <button type="submit" className="btn" disabled={busy || !question.trim() || (!backend.checking && !backend.assistant)}>
            {busy ? "Waiting…" : "Ask"}
          </button>
        </div>
      </form>
    </div>
  );
}
