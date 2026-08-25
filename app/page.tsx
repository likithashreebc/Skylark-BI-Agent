"use client";

import { useEffect, useState } from "react";

type MetricItem = {
  label: string;
  value: string;
  subtext?: string;
};

type Result = {
  answer: string;
  insights: string[];
  dataQuality: string[];
  metrics?: MetricItem[];
  followUps?: string[];
  source?: { deals: number; workOrders: number };
};

type DiagnosticData = {
  ok: boolean;
  deals?: {
    boardId: string;
    boardName: string;
    records: number;
    mappedFields: Record<string, { id: string; title: string; type: string } | null>;
  };
  workOrders?: {
    boardId: string;
    boardName: string;
    records: number;
    mappedFields: Record<string, { id: string; title: string; type: string } | null>;
  };
};

const defaultSuggestions = [
  "How is our pipeline looking?",
  "Show me the pipeline for Energy",
  "How is our sales pipeline looking this quarter?",
  "What revenue can we reasonably expect from the current pipeline?",
  "Which sectors have a strong sales pipeline but relatively weak execution?",
  "Prepare a leadership update for this quarter",
  "How are our operations and work orders doing?"
];

export default function Home() {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<Array<{ q: string; r: Result }>>([]);
  const [showDiag, setShowDiag] = useState(false);
  const [diag, setDiag] = useState<DiagnosticData | null>(null);

  useEffect(() => {
    // Initial fetch of board health
    fetch("/api/health")
      .then(res => res.json())
      .then(data => { if (data.ok) setDiag(data); })
      .catch(() => {});
  }, []);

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
      if (!res.ok) throw new Error(data.error || "Failed to process query.");
      setResult(data);
      setHistory(prev => [{ q: text, r: data }, ...prev]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "An unexpected error occurred.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="shell">
      {/* Header */}
      <header className="header">
        <div>
          <div className="eyebrow">SKYLARK DRONES · EXECUTIVE BI</div>
          <h1>Business Intelligence Agent</h1>
          <p>Instant, deterministic answers across live Deals & Work Orders on Monday.com.</p>
        </div>
        <div className="header-actions">
          <button
            className="diag-toggle"
            onClick={() => setShowDiag(!showDiag)}
            title="Inspect Monday.com connection and schema"
          >
            <span className="live-dot" />
            Live Monday.com ({diag?.deals?.records ?? "345"} Deals · {diag?.workOrders?.records ?? "175"} WO)
          </button>
        </div>
      </header>

      {/* Diagnostics Panel (Collapsible) */}
      {showDiag && diag && (
        <section className="diag-panel">
          <div className="diag-header">
            <h3>Monday.com Live Board Schema & Diagnostics</h3>
            <button className="diag-close" onClick={() => setShowDiag(false)}>✕</button>
          </div>
          <div className="diag-grid">
            <div className="diag-card">
              <h4>Deals Board: {diag.deals?.boardName || "Deals"} ({diag.deals?.boardId})</h4>
              <p><strong>{diag.deals?.records}</strong> total deal records loaded.</p>
              <ul>
                {Object.entries(diag.deals?.mappedFields || {}).map(([f, col]) => (
                  <li key={f}>
                    <code>{f}</code>: {col ? `"${col.title}" (${col.type})` : <span className="unmapped">Not Mapped</span>}
                  </li>
                ))}
              </ul>
            </div>
            <div className="diag-card">
              <h4>Work Orders Board: {diag.workOrders?.boardName || "Work Orders"} ({diag.workOrders?.boardId})</h4>
              <p><strong>{diag.workOrders?.records}</strong> total work orders loaded.</p>
              <ul>
                {Object.entries(diag.workOrders?.mappedFields || {}).map(([f, col]) => (
                  <li key={f}>
                    <code>{f}</code>: {col ? `"${col.title}" (${col.type})` : <span className="unmapped">Not Mapped</span>}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* Query Card */}
      <section className="hero-card">
        <label htmlFor="question">Ask a business question</label>
        <div className="input-row">
          <input
            id="question"
            value={question}
            onChange={e => setQuestion(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") ask(); }}
            placeholder="e.g. How is our pipeline looking for energy sector this quarter?"
          />
          <button onClick={() => ask()} disabled={loading || !question.trim()}>
            {loading ? "Analyzing…" : "Ask Agent"}
          </button>
        </div>

        {/* Suggested Queries */}
        <div className="suggestions-container">
          <span className="suggestions-label">Executive Quick Queries:</span>
          <div className="suggestions">
            {defaultSuggestions.map(s => (
              <button
                key={s}
                onClick={() => { setQuestion(s); ask(s); }}
                className={question === s ? "active-chip" : ""}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Error Alert */}
      {error && (
        <div className="error">
          <strong>Error:</strong> {error}
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <section className="response-card loading">
          <div className="spinner" />
          <div>
            <strong>Querying live Monday.com boards…</strong>
            <p>Fetching raw records, normalizing dates & currency, calculating cross-board metrics.</p>
          </div>
        </section>
      )}

      {/* Active Response */}
      {result && !loading && (
        <section className="response-card">
          <div className="response-top">
            <div>
              <div className="eyebrow">INTELLIGENCE REPORT</div>
              <h2>Executive Analysis</h2>
            </div>
            {result.source && (
              <div className="source">
                {result.source.deals} deals · {result.source.workOrders} work orders
              </div>
            )}
          </div>

          {/* Metric Cards */}
          {result.metrics && result.metrics.length > 0 && (
            <div className="metrics">
              {result.metrics.map(m => (
                <div className="metric" key={m.label}>
                  <span className="metric-label">{m.label}</span>
                  <strong className="metric-value">{m.value}</strong>
                  {m.subtext && <small className="metric-subtext">{m.subtext}</small>}
                </div>
              ))}
            </div>
          )}

          {/* Formatted Answer */}
          <div className="answer-box">
            {result.answer.split("\n\n").map((para, i) => {
              if (para.startsWith("# ")) {
                return <h2 key={i} className="answer-h1">{para.replace("# ", "")}</h2>;
              }
              if (para.startsWith("## ")) {
                return <h3 key={i} className="answer-h2">{para.replace("## ", "")}</h3>;
              }
              if (para.startsWith("### ")) {
                return <h4 key={i} className="answer-h3">{para.replace("### ", "")}</h4>;
              }
              if (para.startsWith("---")) {
                return <hr key={i} className="answer-divider" />;
              }
              return (
                <p key={i} className="answer-p" dangerouslySetInnerHTML={{
                  __html: para
                    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
                    .replace(/• /g, "<span class='bullet'>•</span> ")
                    .replace(/\n/g, "<br/>")
                }} />
              );
            })}
          </div>

          {/* Key Insights */}
          {result.insights?.length > 0 && (
            <div className="block insights-block">
              <h3>💡 Key Business Insights</h3>
              <ul>
                {result.insights.map((x, i) => <li key={i}>{x}</li>)}
              </ul>
            </div>
          )}

          {/* Data Quality & Caveats */}
          {result.dataQuality?.length > 0 && (
            <div className="block warning-block">
              <h3>⚠️ Data Quality & Resilience Caveats</h3>
              <ul>
                {result.dataQuality.map((x, i) => <li key={i}>{x}</li>)}
              </ul>
            </div>
          )}

          {/* Follow-up Drill-downs */}
          {result.followUps && result.followUps.length > 0 && (
            <div className="block followups-block">
              <span className="followups-label">Recommended Follow-up Questions:</span>
              <div className="suggestions">
                {result.followUps.map(s => (
                  <button key={s} onClick={() => { setQuestion(s); ask(s); }}>
                    {s} →
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* History Log (Previous queries) */}
      {history.length > 1 && (
        <section className="history-section">
          <h3>Recent Questions in this Session</h3>
          <div className="history-list">
            {history.slice(1, 4).map((item, idx) => (
              <div key={idx} className="history-item" onClick={() => { setResult(item.r); setQuestion(item.q); }}>
                <span>💬 {item.q}</span>
                <small>{item.r.metrics?.[0]?.value || "View result"}</small>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Footer */}
      <footer>
        Skylark Drones BI Agent · Live Read-Only Monday.com Integration · Dynamic Calculation Layer
      </footer>
    </main>
  );
}