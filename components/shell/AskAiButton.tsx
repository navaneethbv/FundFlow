"use client";

import Link from "next/link";
import { useState } from "react";
import Button from "@/components/ui/Button";
import FormMessage from "@/components/ui/FormMessage";
import Modal from "@/components/ui/Modal";
import { Sparkles, X } from "@/components/ui/icons";

const SUGGESTED_QUESTIONS = [
  "Where did my spending increase most this month?",
  "What are my largest recurring expenses?",
  "How does my dining spend compare to last month?",
];

export default function AskAiButton() {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submitQuestion(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    setAnswer(null);
    try {
      const response = await fetch("/api/ai/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed }),
      });
      const data = (await response.json().catch(() => null)) as {
        answer?: string;
        error?: string;
      } | null;
      if (!response.ok) {
        setError(data?.error ?? "Could not answer that question right now.");
        return;
      }
      setAnswer(data?.answer ?? "No answer returned.");
    } catch {
      setError("Network error while asking your money. Try again.");
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitQuestion(question);
  }

  return (
    <>
      <button
        type="button"
        title="Ask your money"
        onClick={() => {
          setOpen(true);
        }}
        className="inline-flex h-9 w-full items-center justify-center gap-3 rounded-field px-0 text-base font-medium text-accent transition-colors duration-150 hover:bg-panel-hover focus-visible:outline-2 lg:justify-start lg:px-3 group-data-[collapsed=true]/sidebar:justify-center group-data-[collapsed=true]/sidebar:px-0"
      >
        <Sparkles aria-hidden className="h-4 w-4 shrink-0" />
        <span className="sr-only lg:not-sr-only group-data-[collapsed=true]/sidebar:sr-only">
          Ask your money
        </span>
      </button>

      <Modal
        open={open}
        onClose={() => {
          setOpen(false);
        }}
        titleId="ask-ai-modal-title"
        placement="sheet"
        className="max-w-lg"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="ask-ai-modal-title" className="card-title">
              Ask your money
            </h2>
            <p className="mt-1 text-xs text-muted">
              One-shot Q&amp;A over privacy-safe monthly category and merchant aggregates. No balances or account numbers are sent.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close Ask your money"
            onClick={() => {
              setOpen(false);
            }}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-panel-hover hover:text-foreground focus-visible:outline-2"
          >
            <X aria-hidden className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <label htmlFor="ask-ai-input" className="block text-sm font-medium text-foreground">
            Your question
          </label>
          <textarea
            id="ask-ai-input"
            rows={3}
            maxLength={300}
            required
            placeholder="e.g. How much did I spend on groceries last month?"
            value={question}
            onChange={(event) => {
              setQuestion(event.target.value);
            }}
            className="w-full rounded-field border border-panel-border bg-panel p-3 text-sm text-foreground placeholder:text-muted focus:border-accent focus-visible:outline-2"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-muted tabular-nums">
              {question.length}/300
            </span>
            <Button type="submit" loading={loading} disabled={!question.trim() || loading}>
              {loading ? "Thinking..." : "Ask"}
            </Button>
          </div>
        </form>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {SUGGESTED_QUESTIONS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={loading}
              onClick={() => {
                setQuestion(prompt);
                void submitQuestion(prompt);
              }}
              className="rounded-field border border-panel-border bg-panel-2 px-2.5 py-1.5 text-left text-xs text-muted transition-colors hover:bg-panel-hover hover:text-foreground focus-visible:outline-2 disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>

        {error && <FormMessage message={error} className="mt-4 text-sm" />}

        {answer && (
          <output
            htmlFor="ask-ai-input"
            data-money
            className="mt-4 block whitespace-pre-wrap rounded-field border border-panel-border bg-panel-2 p-3 text-sm leading-6 text-foreground"
          >
            {answer}
          </output>
        )}

        <p className="mt-4 text-xs text-muted">
          Manage AI consent in{" "}
          <Link
            href="/settings?section=integrations"
            onClick={() => {
              setOpen(false);
            }}
            className="font-medium text-accent hover:underline"
          >
            Settings → Integrations
          </Link>
          .
        </p>
      </Modal>
    </>
  );
}
