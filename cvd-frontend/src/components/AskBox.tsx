import { useState } from "react";
import type { FormEvent } from "react";
import { getToken } from "@/services/api";
import { BACKEND_URL } from "@/lib/config";
import { useBackendStatus } from "../hooks/useBackendStatus";

interface Message {
  from: "you" | "assistant";
  text: string;
}

// The result on screen, in percent. Sent with a question so the answer can refer to it.
export interface AskContext {
  riskPercentage: number;
  framinghamPercentage: number;
}

interface AskBoxProps {
  context?: AskContext;
  // Ready-made questions shown as buttons, for example "Explain this result".
  starters?: string[];
  placeholder?: string;
}

const NOT_AVAILABLE = "The assistant is not available right now. Your question was not answered.";

// A question box answered by a language model. Used on the "Ask a question"
// page and under a calculator result. No account needed.
export function AskBox({ context, starters = [], placeholder }: AskBoxProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const backend = useBackendStatus();
  const off = !backend.checking && !backend.assistant;

  const ask = async (text: string) => {
    if (!text || busy) return;
    setQuestion("");
    setError(null);
    setBusy(true);
    setMessages((current) => [...current, { from: "you", text }, { from: "assistant", text: "" }]);

    // The answer arrives in pieces. Each piece is added to the last message.
    let received = "";
    const appendToAnswer = (piece: string) => {
      received += piece;
      setMessages((current) => {
        const last = current[current.length - 1];
        return [...current.slice(0, -1), { ...last, text: last.text + piece }];
      });
    };

    const token = getToken();
    try {
      const response = await fetch(`${BACKEND_URL}/api/ai/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ message: text, ...(context ? { context } : {}) }),
      });
      if (response.status === 429) {
        throw new Error("You have asked many questions in a short time. Please try again in a few minutes.");
      }
      if (!response.ok || !response.body) throw new Error(NOT_AVAILABLE);

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        appendToAnswer(decoder.decode(value, { stream: true }));
      }
      if (!received.trim()) throw new Error(NOT_AVAILABLE); // an empty answer is a failure, not an answer
    } catch (problem) {
      // Drop the empty answer and say what happened.
      setMessages((current) => (current[current.length - 1]?.text === "" ? current.slice(0, -1) : current));
      setError(problem instanceof Error && !(problem instanceof TypeError) ? problem.message : NOT_AVAILABLE);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    ask(question.trim());
  };

  return (
    <div>
      {off && (
        <p role="alert" className="mb-3 rounded border border-line p-3 text-sm text-warn">
          The assistant is not available right now.
        </p>
      )}

      {starters.length > 0 && messages.length === 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {starters.map((starter) => (
            <button key={starter} type="button" className="btn-quiet h-9 text-sm" disabled={busy || off} onClick={() => ask(starter)}>
              {starter}
            </button>
          ))}
        </div>
      )}

      {messages.length > 0 && (
        <div className="mb-4 space-y-4" aria-live="polite">
          {messages.map((message, index) => (
            <div key={index} className={message.from === "you" ? "border-l-2 border-accent pl-3" : "border-l-2 border-line pl-3"}>
              <p className="text-sm font-semibold text-sub">{message.from === "you" ? "You" : "Language model"}</p>
              <p className="whitespace-pre-wrap">{message.text || "…"}</p>
            </div>
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="mb-3 text-sm text-bad">
          {error}
        </p>
      )}

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          aria-label="Your question"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={placeholder ?? "For example: what does systolic blood pressure mean?"}
          maxLength={500}
          className="field-input"
        />
        <button type="submit" className="btn" disabled={busy || !question.trim() || off}>
          {busy ? "Waiting…" : "Ask"}
        </button>
      </form>
    </div>
  );
}
