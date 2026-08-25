# Skylark BI Agent

A read-only founder-level Business Intelligence agent for the Skylark Drones assignment.

## What it does

- Reads **Deals** and **Work Orders** dynamically from monday.com.
- Handles messy/missing values.
- Normalizes sector text and parses dates, amounts and probability labels.
- Answers pipeline and expected-revenue questions.
- Supports quarter-specific analysis without pretending missing Close Dates are zero.
- Reports data-quality caveats.
- Provides a conversational web interface.
- Core BI calculations and responses work without an OpenAI API key.
- OpenAI is optional and is not required for the assignment prototype.
- No business dataset is hardcoded into the production application.

## Architecture

Browser → Next.js API route → monday.com GraphQL API → normalization/calculation layer → optional OpenAI synthesis → browser.

The application queries monday.com on every chat request, so changes made to the boards are reflected in subsequent queries. No OpenAI quota is required for the core BI workflow.

## Setup

### 1. Create the two monday.com boards

Create/import:

- Deals
- Work Orders

The production source of truth is monday.com, not the Excel files.

### 2. Get board IDs

Open each board. The number in:

`https://YOUR_ACCOUNT.monday.com/boards/123456789`

is the board ID.

### 3. Create environment variables

Copy `.env.example` to `.env.local`:

```bash
MONDAY_API_TOKEN=...
DEALS_BOARD_ID=...
WORK_ORDERS_BOARD_ID=...
OPENAI_API_KEY=...
OPENAI_MODEL=gpt-4.1-mini
```

Never commit `.env.local`.

### 4. Install and run

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### 5. Production build

```bash
npm run build
npm start
```

## Example questions

- How is our pipeline looking?
- Show me the pipeline for Energy
- How is our sales pipeline looking this quarter?
- What revenue can we reasonably expect from the current pipeline?
- Give me an overall business health summary based on our deals and work orders.
- Which sectors have a strong sales pipeline but relatively weak execution?
- Prepare a leadership update for this quarter.

## Data resilience

The agent:

- treats missing values as missing, not automatically as zero;
- reports missing Close Dates and probabilities;
- excludes invalid dates from date-specific calculations;
- normalizes casing and whitespace for sector matching;
- parses currency-like numeric strings;
- calculates expected revenue only where amount and probability are both usable.

### Probability assumption

The supplied workbook contains labels such as `High`, `Medium`, and `Low` rather than a numeric probability. The prototype uses:

- High = 75%
- Medium = 50%
- Low = 25%

This is an explicit assignment assumption and should be changed if Skylark provides an official mapping.

## Security

- Monday API token is server-side only.
- OpenAI API key is server-side only.
- `.env.local` must not be committed.
- The application performs read-only Monday operations.

## Deployment

Deploy the Next.js app to a platform such as Vercel.

Add these environment variables in the deployment settings:

`MONDAY_API_TOKEN`, `DEALS_BOARD_ID`, `WORK_ORDERS_BOARD_ID`, `OPENAI_API_KEY`, and optionally `OPENAI_MODEL`.

## Known limitations

- Natural-language fallback uses a sample of live records for presentation; deterministic calculations should be used for important numeric answers.
- The prototype intentionally prioritizes the assignment's core workflow over a large dashboard.
- Real-time push/webhook synchronization is unnecessary for this read-only assignment because each question fetches current board data.
- Sector aliasing should be extended only after observing actual Monday values.

## AI tools used

Document the actual tools used during development (for example ChatGPT, Cursor, GitHub Copilot) and explain where they assisted.

## Suggested submission checklist

- [ ] Hosted application is publicly accessible.
- [ ] GitHub repository is public/accessibly shared.
- [ ] `.env.local` and secrets are excluded from Git.
- [ ] Monday boards are accessible to the API token.
- [ ] README is complete.
- [ ] Decision Log is included.
- [ ] Example queries have been tested.
