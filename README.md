# Skylark Drones — Monday.com Business Intelligence Agent

An executive-grade, read-only Business Intelligence AI Agent built for the Skylark Drones technical assignment. The agent dynamically queries live **Deals** (Sales Pipeline) and **Work Orders** (Operational Project Execution) from **Monday.com**, normalizes messy real-world records, performs deterministic financial calculations, and provides founder-level answers and leadership updates.

---

## 🌟 Core Features

1. **Live Monday.com Integration (GraphQL API v2)**
   - Fully dynamic — **no business data is hardcoded** into the codebase.
   - Read-only operations ensure complete security of source CRM and operations boards.
   - Built-in in-memory caching (15s TTL) protects against API rate limits during rapid executive Q&A.

2. **Resilient Handling of Messy Data**
   - Multi-strategy column discovery handles standard titles, renamed columns, and headerless CSV imports.
   - Currency normalization strips currency symbols (`₹`, `$`), commas, decimals, and string anomalies.
   - Defensive date parsing handles ISO dates, localized slashes (`DD/MM/YYYY`), and missing values.
   - Explicit **Data Quality & Resilience Caveats** highlight missing close dates or unweighted deals in every response.

3. **Founder-Level Business Intelligence**
   - **Sales Pipeline Analytics**: Total pipeline, open vs. won vs. lost, stage breakdowns, and sector distribution.
   - **Energy Sector Grouping**: Intelligently aggregates `Powerline` and `Renewables` (alongside support for Mining, Railways, Construction, etc.).
   - **Expected Revenue (Probability-Weighted)**: Applies standard confidence mappings (`High` = 75%, `Medium` = 50%, `Low` = 25%) to project cash flow.
   - **Cross-Board Intelligence (Sales vs. Execution)**: Joins Deals and Work Orders across sectors to highlight sectors with large sales demand but low delivery completion (e.g. Powerline delivery bottlenecks).
   - **Operational Metrics**: Work order statuses (Completed, Ongoing, Not Started, Stuck), completion rates, and billing health.
   - **Executive Leadership Update Generator**: Formats a complete 5-part C-level briefing (Summary, Financial Overview, Operations, Bottlenecks & Strategic Actions).

---

## 🏗️ Architecture

```
┌────────────────────────────────────────────────────────┐
│                   Executive Web UI                     │
│    (Next.js 15 + React 19 + TypeScript + Tailwind)     │
└───────────────────────────┬────────────────────────────┘
                            │ POST /api/chat
                            ▼
┌────────────────────────────────────────────────────────┐
│               Deterministic BI Engine                  │
│       Intent Routing & Normalization Layer (lib/)      │
│  • Multi-strategy Schema Discovery (lib/normalize.ts)  │
│  • Cross-Board Aggregator & Analytics (lib/analytics.ts│
└───────────────────────────┬────────────────────────────┘
                            │ GraphQL Query (Pagination)
                            ▼
┌────────────────────────────────────────────────────────┐
│                 Monday.com GraphQL API                 │
│         • Deals Board (Sales Pipeline Data)            │
│         • Work Orders Board (Execution Project Data)   │
└────────────────────────────────────────────────────────┘
```

---

## 🚀 Getting Started

### 1. Prerequisites
- **Node.js**: v18.18+ or v20+ / v22+
- **Monday.com Account** with API Token and two boards created:
  - **Deals** board
  - **Work Orders** board

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```

Populate `.env.local` with your Monday.com credentials:
```env
MONDAY_API_TOKEN=your_monday_api_token_here
DEALS_BOARD_ID=5030849306
WORK_ORDERS_BOARD_ID=5030849272
```

### 3. Install Dependencies & Run Locally
```bash
npm install
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

### 4. Production Build
```bash
npm run build
npm start
```

---

## 💬 Example Executive Queries

- **"How is our pipeline looking?"** — High-level sales pipeline summary, active open deals, and top sector breakdowns.
- **"Show me the pipeline for Energy"** — Aggregated pipeline across Powerline and Renewables.
- **"How is our sales pipeline looking this quarter?"** — Pipeline forecast filtering for deals with tentative close dates in the quarter.
- **"What revenue can we reasonably expect from the current pipeline?"** — Probability-weighted expected revenue breakdown by High, Medium, and Low buckets.
- **"Which sectors have a strong sales pipeline but relatively weak execution?"** — Cross-board analysis identifying operational delivery bottlenecks (e.g. Powerline, Railways).
- **"Prepare a leadership update for this quarter"** — Full executive briefing structured for leadership reviews.
- **"How are our operations and work orders doing?"** — Operational delivery status, completion rates, and active flight operations.

---

## 🔍 Diagnostic & Health Check Endpoint

Access `/api/health` to verify live board connections, mapped column schemas, and total record counts:
```bash
curl http://localhost:3000/api/health
```

---

## 📄 Decision Log

See [DECISION_LOG.md](DECISION_LOG.md) for full documentation on:
- Key assumptions (Probability weights, Energy sector definition, Tentative dates)
- Architectural trade-offs and rationale
- Interpretation of Leadership Updates
- What we would improve with more time

