 "use client";

import { useState } from "react";

type Result = {
  answer: string;
  insights: string[];
  dataQuality: string[];
  metrics?: { label: string; value: string }[];
  source?: { deals: number; workOrders: number };
};

const suggestions = [
  "How is our pipeline looking?",
  "Show me the pipeline for Energy",
  "How is our sales pipeline looking this quarter?",
  "What revenue can we reasonably expect from the current pipeline?",
  "Which sectors have a strong sales pipeline but relatively weak execution?",
  "Prepare a leadership update for this quarter."
];

export default function Home() {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");

  async function ask(q = question) {
    const text = q.trim();
    if (!text || loading) return;
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: text })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");
      setResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="shell">
      <header className="header">
        <div>
          <div className="eyebrow">SKYLARK DRONES</div>
          <h1>Business Intelligence Agent</h1>
          <p>Ask founder-level questions about live Deals and Work Orders data.</p>
        </div>
        <div className="live"><span /> Live monday.com data</div>
      </header>

      <section className="hero-card">
        <label htmlFor="question">Ask a business question</label>
        <div className="input-row">
          <input
            id="question"
            value={question}
            onChange={e => setQuestion(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") ask(); }}
            placeholder="e.g. How is our energy pipeline this quarter?"
          />
          <button onClick={() => ask()} disabled={loading || !question.trim()}>
            {loading ? "Analyzing…" : "Ask Agent"}
          </button>
        </div>
        <div className="suggestions">
          {suggestions.map(s => (
            <button key={s} onClick={() => { setQuestion(s); ask(s); }}>{s}</button>
          ))}
        </div>
      </section>

      {error && <div className="error">{error}</div>}

      {loading && (
        <section className="response-card loading">
          <div className="spinner" />
          <div>
            <strong>Analyzing live business data…</strong>
            <p>Fetching monday.com boards, normalizing records and calculating metrics.</p>
          </div>
        </section>
      )}

      {result && !loading && (
        <section className="response-card">
          <div className="response-top">
            <div>
              <div className="eyebrow">AGENT RESPONSE</div>
              <h2>Business analysis</h2>
            </div>
            {result.source && (
              <div className="source">
                {result.source.deals} deals · {result.source.workOrders} work orders
              </div>
            )}
          </div>

          {result.metrics && result.metrics.length > 0 && (
            <div className="metrics">
              {result.metrics.map(m => (
                <div className="metric" key={m.label}>
                  <span>{m.label}</span>
                  <strong>{m.value}</strong>
                </div>
              ))}
            </div>
          )}

          <div className="answer">{result.answer}</div>

          {result.insights?.length > 0 && (
            <div className="block">
              <h3>Key insights</h3>
              <ul>{result.insights.map((x, i) => <li key={i}>{x}</li>)}</ul>
            </div>
          )}

          {result.dataQuality?.length > 0 && (
            <div className="block warning-block">
              <h3>Data quality & caveats</h3>
              <ul>{result.dataQuality.map((x, i) => <li key={i}>{x}</li>)}</ul>
            </div>
          )}
        </section>
      )}

      <footer>
        Read-only prototype · Data is fetched dynamically from monday.com · No business data is hardcoded
      </footer>
    </main>
  );
}