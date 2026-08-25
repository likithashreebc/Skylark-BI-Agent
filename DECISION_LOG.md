# Skylark Monday.com Business Intelligence Agent — Decision Log

## 1. Context & Architecture Overview

The Skylark BI Agent is built to provide founders and executives with fast, deterministic, and accurate answers across commercial sales pipeline (**Deals**) and project execution (**Work Orders**) hosted on **Monday.com**.

### Tech Stack & Rationale
- **Next.js 15 (App Router) + React 19 + TypeScript**: Provides a robust, full-stack serverless architecture where Monday.com API tokens and queries remain secure on the server side while delivering an ultra-responsive client interface.
- **Monday.com GraphQL API v2**: Directly queries boards dynamically on each session without hardcoding static CSV records, ensuring data freshness and true read-only operation.
- **Deterministic Computational BI Engine**: Performs arithmetic, date interval evaluations, probability weighting, and cross-board joins in code rather than delegating calculations to a probabilistic LLM. This completely prevents numeric hallucinations and ensures 100% reproducible metrics.

---

## 2. Key Assumptions Made

1. **Closure Probability Mapping**:
   - The source data uses qualitative labels: `High`, `Medium`, and `Low`.
   - **Assumption**: `High` is mapped to **75% (0.75)**, `Medium` to **50% (0.50)**, and `Low` to **25% (0.25)**. If numeric percentages or decimal values are provided, they are parsed directly. Deals lacking probability are quantified and reported as caveats rather than silently dropped or assumed zero.
2. **Energy Sector Grouping**:
   - In drone infrastructure operations, "Energy" queries frequently span electrical transmission and generation.
   - **Assumption**: When a founder asks for "Energy sector", the agent aggregates **Powerline** and **Renewables** (solar, wind) alongside any explicitly labeled **Energy** records, while continuing to support isolated queries for Powerline, Mining, Railways, Construction, etc.
3. **Pipeline Timeline & Date Filtering (Tentative vs. Actual Close Dates)**:
   - In real CRM datasets, `Close Date (A)` is only populated when a deal is closed/won, leaving open pipeline dates blank.
   - **Assumption**: Quarterly pipeline forecasts evaluate `Tentative Close Date` (projected close date) first, falling back to `Close Date (A)`, and transparently report date completeness.
4. **Read-Only Operation**:
   - The agent strictly performs read queries against Monday.com and never issues mutations (create, update, delete).

---

## 3. Data Resilience & Handling Messy Real-World Data

Real-world business data is imperfect. The agent handles common data quality hurdles:
- **Multi-Strategy Schema Discovery**: Discovers columns via standard header titles, imported row-1 headers (e.g. `'489360'`, `'High'`, `'Mining'`), and heuristic fallback by column type and value distribution.
- **Currency & Numeric Normalization**: Strips `₹`, `$`, commas, and whitespace, safely converting values and flagging invalid records.
- **Defensive Date Normalization**: Supports ISO dates (`YYYY-MM-DD`), localized slashes (`DD/MM/YYYY`), and flags missing dates.
- **Transparent Caveat Reporting**: Every response includes an explicit **Data Quality & Caveats** section listing the exact count and percentage of missing dates, unparseable values, or unweighted records.

---

## 4. Interpretation of "Leadership Updates" (Optional Requirement)

We interpreted the **Leadership Update** not as a raw dump of numbers, but as a structured, C-level executive briefing designed to drive management decisions:
1. **Executive Summary**: High-level synthesis of commercial pipeline health and operational delivery capacity.
2. **Financial & Pipeline Overview**: Total pipeline value, probability-weighted expected cashflow, high-confidence realization (75% probability), and leading revenue sectors.
3. **Operational Execution Health**: Total active work orders, completion efficiency rate (%), and paused/stuck projects requiring escalation.
4. **Strategic Risks & Operational Bottlenecks**: Cross-board identification of sectors with large sales demand but low operational completion (e.g. Powerline has ₹81.29 Cr pipeline with 66.7% work orders pending).
5. **Recommended Executive Actions**: Concrete next steps for sales and operations leadership (e.g., flight crew resource re-allocation, unblocking stuck accounts).

---

## 5. Trade-Offs Chosen & Why

| Choice | Alternative Considered | Rationale |
| :--- | :--- | :--- |
| **Deterministic Code Analytics** | LLM-based arithmetic & code interpreter | Guarantees zero hallucinations, instantaneous response times, zero token cost/quota dependencies, and reliable production uptime. |
| **Direct GraphQL API Querying** | Background database synchronization / ETL | Meets the core requirement of querying Monday.com dynamically while eliminating database synchronization lag and overhead. |
| **Short-TTL In-Memory Cache (15s)** | Cache on every query or zero caching | Prevents hitting Monday.com rate limits during rapid back-and-forth executive chat turns while ensuring data updates reflect almost immediately. |
| **Focused Executive Conversational UI** | Complex BI drag-and-drop dashboard | Founders need direct, concise answers with actionable insights and metric cards rather than building manual BI charts. |

---

## 6. What We Would Do Differently With More Time

1. **Configurable Column Mapping UI**: Allow administrators to override or fine-tune auto-discovered column mappings directly from the UI.
2. **Automated Export Integrations**: 1-click export of Leadership Updates to PDF, formatted email summaries, or Slack executive channels.
3. **Visual Interactive Trend Charts**: Add time-series charts (Recharts / Chart.js) for quarterly pipeline trajectories and backlog burndown.
4. **Proactive Slack / Teams Webhooks**: Push automated weekly executive summaries when board changes exceed threshold values.
5. **Automated Integration Test Suite**: Add comprehensive Jest / Vitest test cases simulating malformed dates, negative currencies, and missing fields.

