import { useState } from "react";
import type { FormEvent } from "react";
import { getToken } from "@/services/api";

interface Message {
  from: "you" | "assistant";
  text: string;
}

const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/, "");

// A question box for general heart-health questions, answered by a language model.
// Signed-in users only. The server adds the user's latest saved risk from the calculator.
export function AssistantPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

    try {
      const response = await fetch(`${API_URL}/api/ai/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
        body: JSON.stringify({ message: text }),
      });
      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        appendToAnswer(decoder.decode(value, { stream: true }));
      }
    } catch {
      // Drop the empty answer and say what happened.
      setMessages((current) => (current[current.length - 1]?.text === "" ? current.slice(0, -1) : current));
      setError("The assistant is not available right now. Your question was not answered.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-semibold sm:text-3xl">Assistant</h1>
      <div className="mt-3 rounded border border-line bg-wash p-4 text-sm">
        <p className="font-semibold">General education from a language model. Not medical advice.</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Answers are written by a language model (OpenAI gpt-4o-mini), not by a doctor. They can be wrong.</li>
          <li>It explains general facts about heart health. It does not diagnose and does not recommend treatment.</li>
          <li>It is told your latest saved result from the calculator, if you have one. It sees nothing else about you.</li>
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
          <button type="submit" className="btn" disabled={busy || !question.trim()}>
            {busy ? "Waiting…" : "Ask"}
          </button>
        </div>
      </form>
    </div>
  );
}
