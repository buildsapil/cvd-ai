import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { getToken } from "@/services/api";
import { BACKEND_URL } from "@/lib/config";
import { useBackendStatus } from "../hooks/useBackendStatus";

// The result on screen, in percent. Sent with a question so the answer can refer to it.
export interface AskContext {
  riskPercentage: number;
  framinghamPercentage: number;
}

interface Message {
  from: "you" | "assistant";
  text: string;
  // For a question: the result that was sent with it, if any.
  context?: AskContext;
}

interface AskBoxProps {
  context?: AskContext;
  // Ready-made questions shown as buttons, for example "Explain this result".
  starters?: string[];
  placeholder?: string;
  // Tailwind classes for the height of the message list, which scrolls on its own.
  listClassName?: string;
}

const NOT_AVAILABLE = "The assistant is not available right now. Your question was not answered.";
const MAX_LENGTH = 500; // the backend refuses longer questions
export const QUESTION_INPUT_ID = "assistant-question";

const contextKey = (context?: AskContext) =>
  context ? `${context.riskPercentage}/${context.framinghamPercentage}` : "none";

// A question box answered by a language model. Used on the "Ask a question"
// page and in the assistant panel beside the calculator. No account needed.
// Each question is answered on its own: the model does not see earlier questions.
export function AskBox({ context, starters = [], placeholder, listClassName = "max-h-[28rem]" }: AskBoxProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<number | null>(null);
  const backend = useBackendStatus();
  const off = !backend.checking && !backend.assistant;
  const listRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const abort = useRef<AbortController | null>(null);

  // Keep the newest text in view while it arrives, unless the reader has scrolled up.
  useEffect(() => {
    const list = listRef.current;
    if (list && stickToBottom.current) list.scrollTop = list.scrollHeight;
  }, [messages]);

  // Stop a running answer when the component goes away.
  useEffect(() => () => abort.current?.abort(), []);

  const ask = async (text: string) => {
    if (!text || busy || off) return;
    setQuestion("");
    setError(null);
    setBusy(true);
    stickToBottom.current = true;
    setMessages((current) => [...current, { from: "you", text, context }, { from: "assistant", text: "" }]);

    // The answer arrives in pieces. Each piece is added to the last message.
    let received = "";
    const appendToAnswer = (piece: string) => {
      received += piece;
      setMessages((current) => {
        const last = current[current.length - 1];
        return [...current.slice(0, -1), { ...last, text: last.text + piece }];
      });
    };

    const controller = new AbortController();
    abort.current = controller;
    const token = getToken();
    try {
      const response = await fetch(`${BACKEND_URL}/api/ai/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ message: text, ...(context ? { context } : {}) }),
        signal: controller.signal,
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
      if (controller.signal.aborted) {
        // Stopped by the reader: keep what arrived, drop an empty answer, no error.
        setMessages((current) => (current[current.length - 1]?.text === "" ? current.slice(0, -1) : current));
      } else {
        // Drop the empty answer and say what happened.
        setMessages((current) => (current[current.length - 1]?.text === "" ? current.slice(0, -1) : current));
        setError(problem instanceof Error && !(problem instanceof TypeError) ? problem.message : NOT_AVAILABLE);
      }
    } finally {
      if (abort.current === controller) abort.current = null;
      setBusy(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    ask(question.trim());
  };

  const clear = () => {
    abort.current?.abort();
    setMessages([]);
    setError(null);
    setCopied(null);
  };

  const copy = async (index: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(index);
      window.setTimeout(() => setCopied((current) => (current === index ? null : current)), 1500);
    } catch {
      // Copying can be blocked by the browser. The text can still be selected by hand.
    }
  };

  // Starters show before the first question, and again when the result on screen
  // has changed since the last question.
  const lastQuestion = [...messages].reverse().find((message) => message.from === "you");
  const showStarters =
    starters.length > 0 && !busy && (!lastQuestion || contextKey(lastQuestion.context) !== contextKey(context));

  return (
    <div>
      {off && (
        <p role="alert" className="mb-3 rounded border border-line bg-wash p-3 text-sm text-warn">
          The assistant is not available right now.
        </p>
      )}

      {messages.length > 0 && (
        <div className="mb-3">
          <div
            ref={listRef}
            role="log"
            aria-label="Questions and answers"
            aria-busy={busy}
            onScroll={(event) => {
              const list = event.currentTarget;
              stickToBottom.current = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
            }}
            className={`space-y-4 overflow-y-auto overscroll-contain pr-1 ${listClassName}`}
          >
            {messages.map((message, index) => {
              const previous = messages.slice(0, index).reverse().find((m) => m.from === "you");
              const newContext =
                message.from === "you" && contextKey(previous?.context) !== contextKey(message.context);
              const isFirst = message.from === "you" && !previous;
              return (
                <div key={index} className="animate-appear">
                  {newContext && (message.context || !isFirst) && (
                    <p className="mb-3 flex items-center gap-2 text-center text-xs text-sub">
                      <span className="h-px flex-1 bg-line" aria-hidden="true" />
                      {message.context
                        ? `${isFirst ? "Result sent" : "New result sent"}: this model ${message.context.riskPercentage.toFixed(1)}%, Framingham ${message.context.framinghamPercentage.toFixed(1)}%`
                        : "No result on screen"}
                      <span className="h-px flex-1 bg-line" aria-hidden="true" />
                    </p>
                  )}
                  {message.from === "you" ? (
                    <div className="ml-6 rounded bg-accent-wash px-3 py-2">
                      <p className="sr-only">You asked:</p>
                      <p className="whitespace-pre-wrap">{message.text}</p>
                    </div>
                  ) : (
                    <div className="border-l-2 border-line pl-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-sub">Language model</p>
                      {message.text === "" ? (
                        <p className="mt-1 flex items-center gap-1 py-1">
                          <span className="sr-only">Writing an answer…</span>
                          <span aria-hidden="true" className="typing-dot" />
                          <span aria-hidden="true" className="typing-dot [animation-delay:150ms]" />
                          <span aria-hidden="true" className="typing-dot [animation-delay:300ms]" />
                        </p>
                      ) : (
                        <>
                          <p className="mt-1 whitespace-pre-wrap">{message.text}</p>
                          {!(busy && index === messages.length - 1) && (
                            <button
                              type="button"
                              onClick={() => copy(index, message.text)}
                              className="mt-1 rounded px-1 text-sm text-sub transition-colors duration-150 hover:text-ink"
                            >
                              {copied === index ? "Copied" : "Copy answer"}
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              onClick={clear}
              className="rounded px-1 text-sm text-sub transition-colors duration-150 hover:text-ink"
            >
              Clear conversation
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="mb-3 text-sm text-bad">
          {error}
        </p>
      )}

      {showStarters && (
        <div className="mb-3">
          <p className="mb-2 text-sm text-sub">{messages.length > 0 ? "Suggested questions" : "Try one of these"}</p>
          <div className="flex flex-wrap gap-2">
            {starters.map((starter) => (
              <button key={starter} type="button" className="chip" disabled={off} onClick={() => ask(starter)}>
                {starter}
              </button>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          id={QUESTION_INPUT_ID}
          aria-label="Your question"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={placeholder ?? "For example: what does systolic blood pressure mean?"}
          maxLength={MAX_LENGTH}
          disabled={off}
          className="field-input disabled:bg-wash"
        />
        {busy ? (
          <button type="button" className="btn-quiet shrink-0" onClick={() => abort.current?.abort()}>
            Stop
          </button>
        ) : (
          <button type="submit" className="btn shrink-0" disabled={!question.trim() || off}>
            Ask
          </button>
        )}
      </form>
      {question.length > MAX_LENGTH - 100 && (
        <p className="mt-1 text-right text-xs tabular-nums text-sub">
          {question.length} of {MAX_LENGTH} characters
        </p>
      )}
    </div>
  );
}
