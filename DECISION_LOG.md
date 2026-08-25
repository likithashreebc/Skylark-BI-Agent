# Skylark BI Agent — Decision Log

## 1. Monday.com as the source of truth

The supplied Excel files are used to establish the board schema and populate monday.com. The deployed application does not hardcode the Excel records. It queries both monday.com boards dynamically for each question so later edits/additions are reflected automatically.

## 2. Read-only integration

The assignment explicitly requires read-only access. The prototype only fetches board data and never creates, updates, or deletes monday.com records.

## 3. Deterministic business calculations

Amounts, dates, filtering and expected-revenue calculations are performed in application code rather than asking an LLM to perform arithmetic. This reduces hallucination and makes results reproducible.

## 4. Data resilience

Missing Close Dates and Closure Probabilities are not silently treated as zero. Records that cannot be classified for a requested period are excluded from that calculation and reported as a caveat. Text is normalized for comparison, and numeric/date parsing is defensive.

## 5. Expected revenue

The source data uses probability labels such as High/Medium/Low. For this prototype, an explicit assumption maps them to 75%, 50%, and 25%. If Skylark provides an official probability mapping, that mapping should replace the assumption.

## 6. Leadership updates

"Leadership update" is interpreted as a concise executive summary of pipeline, operational status, sector trends, risks, data-quality limitations, and areas needing management attention. It is intentionally not a long report.

## 7. AI dependency

The core prototype does not require an LLM API quota to calculate or answer the mandatory BI questions. This makes the hosted prototype more reliable and keeps arithmetic/filtering deterministic. An LLM can be added later for richer natural-language interpretation and presentation.

## 8. Trade-offs

Given the assignment time constraint, the prototype prioritizes a reliable end-to-end workflow over advanced multi-agent orchestration, vector databases, complex dashboards, and write-back functionality. The architecture leaves room to add tool-based agents, caching, charts, authentication, and richer cross-board analysis later.

## 9. What I would improve with more time

- Add stronger schema discovery and configurable column mappings.
- Add a richer tool-calling agent for arbitrary cross-board questions.
- Add cached board snapshots with refresh controls.
- Add charts and trend analysis.
- Add automated tests against representative messy records.
- Add authentication/authorization for production use.
- Add a stronger leadership-update template with citations to source records.
