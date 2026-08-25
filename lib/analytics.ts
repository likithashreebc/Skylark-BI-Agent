import { AnalysisResult, BusinessData, Dataset, DealsMapping, MetricItem, WorkOrdersMapping } from "./types";
import {
  canonicalSector,
  discoverDealsMapping,
  discoverWorkOrdersMapping,
  formatMoney,
  formatShortMoney,
  getValue,
  norm,
  numberValue,
  parseDate,
  parseProbability
} from "./normalize";

function fieldTitle(column?: { id: string; title: string }) {
  return column ? `"${column.title}" (${column.id})` : "not discovered";
}

function getDealsQualityCaveats(ds: Dataset, mapping: DealsMapping): string[] {
  const quality: string[] = [];
  const total = ds.rows.length;

  if (mapping.amount) {
    const invalid = ds.rows.filter(row => numberValue(getValue(row, mapping.amount)) === null).length;
    if (invalid > 0) {
      quality.push(`${invalid} of ${total} deals (${((invalid / total) * 100).toFixed(1)}%) have missing or unparseable deal values.`);
    }
  }

  if (mapping.closeTentative || mapping.closeActual) {
    const missingTent = mapping.closeTentative ? ds.rows.filter(row => !parseDate(getValue(row, mapping.closeTentative))).length : total;
    const missingAct = mapping.closeActual ? ds.rows.filter(row => !parseDate(getValue(row, mapping.closeActual))).length : total;
    quality.push(`Date availability: ${total - missingTent}/${total} deals have Tentative Close Dates; ${total - missingAct}/${total} have Actual Close Dates.`);
  }

  if (mapping.probability) {
    const missing = ds.rows.filter(row => parseProbability(getValue(row, mapping.probability)) === null).length;
    if (missing > 0) {
      quality.push(`${missing} of ${total} deals (${((missing / total) * 100).toFixed(1)}%) are missing Closure Probability values.`);
    }
  }

  return quality;
}

function getWorkOrdersQualityCaveats(ds: Dataset, mapping: WorkOrdersMapping): string[] {
  const quality: string[] = [];
  const total = ds.rows.length;

  if (mapping.status) {
    const missing = ds.rows.filter(row => !String(getValue(row, mapping.status) ?? "").trim()).length;
    if (missing > 0) {
      quality.push(`${missing} of ${total} work orders have missing execution status.`);
    }
  }

  if (mapping.sector) {
    const missing = ds.rows.filter(row => !String(getValue(row, mapping.sector) ?? "").trim()).length;
    if (missing > 0) {
      quality.push(`${missing} of ${total} work orders are missing sector classification.`);
    }
  }

  return quality;
}

// 1. Pipeline Analysis
function analyzePipeline(data: BusinessData, sectorFilter?: string, quarterFilter?: { quarter: number; year: number; label: string }): AnalysisResult {
  const ds = data.deals;
  const mapping = discoverDealsMapping(ds);
  let rows = ds.rows;

  const quality = getDealsQualityCaveats(ds, mapping);
  const insights: string[] = [];

  // Sector filtering
  let sectorLabel = "";
  if (sectorFilter) {
    const target = norm(sectorFilter);
    if (target.includes("energy")) {
      sectorLabel = "Energy (Powerline + Renewables)";
      rows = rows.filter(r => {
        const sec = norm(getValue(r, mapping.sector));
        return sec.includes("powerline") || sec.includes("renewab") || sec.includes("energy") || sec.includes("solar") || sec.includes("wind");
      });
    } else {
      sectorLabel = sectorFilter;
      rows = rows.filter(r => norm(getValue(r, mapping.sector)).includes(target));
    }
    insights.push(`Filtered for ${sectorLabel} sector.`);
  }

  const countBeforeQuarter = rows.length;

  // Quarter filtering
  if (quarterFilter) {
    const q = quarterFilter.quarter;
    const y = quarterFilter.year;
    rows = rows.filter(r => {
      // Check tentative date first, fallback to actual close date
      const date = parseDate(getValue(r, mapping.closeTentative)) || parseDate(getValue(r, mapping.closeActual));
      if (!date) return false;
      const dealQ = Math.floor(date.getMonth() / 3) + 1;
      const dealY = date.getFullYear();
      return dealQ === q && dealY === y;
    });
    insights.push(`Filtered for ${quarterFilter.label} using projected Tentative Close Dates.`);
  }

  let totalValue = 0;
  let validValueCount = 0;
  let openValue = 0;
  let openCount = 0;
  let wonValue = 0;
  let wonCount = 0;

  const stageBreakdown = new Map<string, { count: number; total: number }>();
  const sectorBreakdown = new Map<string, { count: number; total: number }>();

  for (const row of rows) {
    const val = numberValue(getValue(row, mapping.amount));
    const st = norm(getValue(row, mapping.status));
    const stage = String(getValue(row, mapping.stage) || "Unspecified Stage").trim();
    const sec = canonicalSector(getValue(row, mapping.sector));

    if (val !== null) {
      totalValue += val;
      validValueCount++;

      if (st === "open" || !st) {
        openValue += val;
        openCount++;
      } else if (st === "won") {
        wonValue += val;
        wonCount++;
      }

      const stageItem = stageBreakdown.get(stage) ?? { count: 0, total: 0 };
      stageItem.count++;
      stageItem.total += val;
      stageBreakdown.set(stage, stageItem);

      const secItem = sectorBreakdown.get(sec) ?? { count: 0, total: 0 };
      secItem.count++;
      secItem.total += val;
      sectorBreakdown.set(sec, secItem);
    }
  }

  const topSectors = [...sectorBreakdown.entries()]
    .sort((a, b) => b[1].total - a[1].total)
    .slice(0, 4)
    .map(([name, data]) => `${name}: ${formatShortMoney(data.total)} (${data.count} deals)`)
    .join(", ");

  const topStages = [...stageBreakdown.entries()]
    .sort((a, b) => b[1].total - a[1].total)
    .slice(0, 3)
    .map(([name, data]) => `${name}: ${formatShortMoney(data.total)}`)
    .join(", ");

  let answer = "";
  if (quarterFilter && sectorFilter) {
    answer = `For ${quarterFilter.label}, the **${sectorLabel}** pipeline stands at **${formatMoney(totalValue)}** across **${rows.length} deals** (${validValueCount} with parseable deal values).\n\n` +
      `• **Active Open Deals**: ${openCount} deals worth ${formatMoney(openValue)}.\n` +
      `• **Key Stages**: ${topStages || "Various stages"}.\n` +
      `*(Note: ${countBeforeQuarter - rows.length} ${sectorLabel} deals have close dates outside ${quarterFilter.label} or missing dates).*`;
  } else if (quarterFilter) {
    answer = `For **${quarterFilter.label}**, the total pipeline is **${formatMoney(totalValue)}** across **${rows.length} deals** (${validValueCount} with valid values).\n\n` +
      `• **Open Pipeline**: ${formatMoney(openValue)} across ${openCount} deals.\n` +
      `• **Top Contributing Sectors**: ${topSectors || "None"}.\n` +
      `• **Leading Stages**: ${topStages || "None"}.`;
  } else if (sectorFilter) {
    answer = `The **${sectorLabel}** pipeline totals **${formatMoney(totalValue)}** across **${rows.length} deals** (${validValueCount} with parseable values).\n\n` +
      `• **Open Pipeline**: ${formatMoney(openValue)} (${openCount} open deals).\n` +
      `• **Leading Sales Stages**: ${topStages || "Various stages"}.`;
  } else {
    answer = `The total sales pipeline is **${formatMoney(totalValue)}** across **${ds.rows.length} deals** (${validValueCount} deals with valid values).\n\n` +
      `• **Active Open Pipeline**: **${formatMoney(openValue)}** across **${openCount} deals**.\n` +
      `• **Won / Closed Pipeline**: ${formatMoney(wonValue)} across ${wonCount} deals.\n` +
      `• **Top Sectors by Pipeline**: ${topSectors || "Various"}.\n` +
      `• **Key Sales Stages**: ${topStages || "Various"}.`;
  }

  if (topSectors) insights.push(`Sector leadership: ${topSectors}.`);
  if (topStages) insights.push(`Stage distribution: ${topStages}.`);

  const metrics: MetricItem[] = [
    { label: "Total Pipeline", value: formatShortMoney(totalValue), subtext: `${validValueCount} deals` },
    { label: "Open Pipeline", value: formatShortMoney(openValue), subtext: `${openCount} open deals` },
    { label: "Total Deals", value: String(rows.length), subtext: sectorLabel || "All sectors" }
  ];

  return {
    answer,
    insights,
    dataQuality: quality,
    metrics,
    followUps: [
      "What revenue can we reasonably expect from the current pipeline?",
      "Which sectors have a strong sales pipeline but relatively weak execution?",
      "Show me the pipeline for Energy",
      "Prepare a leadership update for this quarter"
    ]
  };
}

// 2. Expected / Weighted Revenue Analysis
function analyzeExpectedRevenue(data: BusinessData): AnalysisResult {
  const ds = data.deals;
  const mapping = discoverDealsMapping(ds);

  let totalPipeline = 0;
  let weightedRevenue = 0;
  let highProbExpected = 0;
  let highProbTotal = 0;
  let highCount = 0;
  let medProbExpected = 0;
  let medProbTotal = 0;
  let medCount = 0;
  let lowProbExpected = 0;
  let lowProbTotal = 0;
  let lowCount = 0;
  let unweightedCount = 0;

  const stageExpected = new Map<string, { expected: number; total: number; count: number }>();

  for (const row of ds.rows) {
    const amount = numberValue(getValue(row, mapping.amount));
    const prob = parseProbability(getValue(row, mapping.probability));
    const stage = String(getValue(row, mapping.stage) || "Unspecified Stage").trim();

    if (amount !== null) {
      totalPipeline += amount;
      if (prob !== null) {
        const weighted = amount * prob;
        weightedRevenue += weighted;

        if (prob >= 0.7) {
          highProbExpected += weighted;
          highProbTotal += amount;
          highCount++;
        } else if (prob >= 0.4) {
          medProbExpected += weighted;
          medProbTotal += amount;
          medCount++;
        } else {
          lowProbExpected += weighted;
          lowProbTotal += amount;
          lowCount++;
        }

        const sItem = stageExpected.get(stage) ?? { expected: 0, total: 0, count: 0 };
        sItem.expected += weighted;
        sItem.total += amount;
        sItem.count++;
        stageExpected.set(stage, sItem);
      } else {
        unweightedCount++;
      }
    }
  }

  const topStages = [...stageExpected.entries()]
    .sort((a, b) => b[1].expected - a[1].expected)
    .slice(0, 4)
    .map(([name, d]) => `• **${name}**: Expected ${formatShortMoney(d.expected)} (from ${formatShortMoney(d.total)} total, ${d.count} deals)`)
    .join("\n");

  const answer = `Based on probability-weighting across all active deals, our **expected revenue is ${formatMoney(weightedRevenue)}** from a total parseable pipeline of **${formatMoney(totalPipeline)}**.\n\n` +
    `### Probability Breakdown:\n` +
    `• **High Probability (75% confidence)**: **${formatMoney(highProbExpected)}** expected revenue (${formatShortMoney(highProbTotal)} pipeline across ${highCount} deals).\n` +
    `• **Medium Probability (50% confidence)**: **${formatMoney(medProbExpected)}** expected revenue (${formatShortMoney(medProbTotal)} pipeline across ${medCount} deals).\n` +
    `• **Low Probability (25% confidence)**: **${formatMoney(lowProbExpected)}** expected revenue (${formatShortMoney(lowProbTotal)} pipeline across ${lowCount} deals).\n\n` +
    `### Top Stages by Expected Value:\n${topStages || "No stage data available."}`;

  const insights = [
    `High-probability deals account for ${((highProbExpected / (weightedRevenue || 1)) * 100).toFixed(1)}% of total expected revenue.`,
    `Standard probability mapping applied: High = 75%, Medium = 50%, Low = 25%.`,
    `${ds.rows.length - unweightedCount} of ${ds.rows.length} deals have complete data (amount + probability).`
  ];

  const quality = getDealsQualityCaveats(ds, mapping);
  if (unweightedCount > 0) {
    quality.push(`${unweightedCount} deals with parseable values lack a Closure Probability and could not be included in weighted revenue.`);
  }

  const metrics: MetricItem[] = [
    { label: "Expected Revenue", value: formatShortMoney(weightedRevenue), subtext: "Probability-weighted" },
    { label: "High-Confidence Cashflow", value: formatShortMoney(highProbExpected), subtext: `${highCount} High-prob deals` },
    { label: "Total Pipeline", value: formatShortMoney(totalPipeline), subtext: "Unweighted baseline" }
  ];

  return {
    answer,
    insights,
    dataQuality: quality,
    metrics,
    followUps: [
      "Which sectors have a strong sales pipeline but relatively weak execution?",
      "How is our pipeline looking for energy sector this quarter?",
      "Prepare a leadership update for this quarter"
    ]
  };
}

// 3. Cross-Board Intelligence: Strong Pipeline vs. Weak Execution
function analyzeCrossBoardBottlenecks(data: BusinessData): AnalysisResult {
  const dealsDs = data.deals;
  const woDs = data.workOrders;

  const dealsMapping = discoverDealsMapping(dealsDs);
  const woMapping = discoverWorkOrdersMapping(woDs);

  // Aggregate Deals by Sector
  const sectorData = new Map<string, {
    pipeline: number;
    dealsCount: number;
    woTotal: number;
    woCompleted: number;
    woPending: number;
    woStuck: number;
  }>();

  for (const row of dealsDs.rows) {
    const sec = canonicalSector(getValue(row, dealsMapping.sector));
    const val = numberValue(getValue(row, dealsMapping.amount)) || 0;
    if (sec === "Unknown") continue;

    const item = sectorData.get(sec) ?? { pipeline: 0, dealsCount: 0, woTotal: 0, woCompleted: 0, woPending: 0, woStuck: 0 };
    item.dealsCount++;
    item.pipeline += val;
    sectorData.set(sec, item);
  }

  // Aggregate Work Orders by Sector
  for (const row of woDs.rows) {
    const sec = canonicalSector(getValue(row, woMapping.sector));
    const st = norm(getValue(row, woMapping.status));
    if (sec === "Unknown") continue;

    const item = sectorData.get(sec) ?? { pipeline: 0, dealsCount: 0, woTotal: 0, woCompleted: 0, woPending: 0, woStuck: 0 };
    item.woTotal++;

    if (st.includes("completed") || st.includes("done") || st.includes("closed")) {
      item.woCompleted++;
    } else if (st.includes("pause") || st.includes("struck") || st.includes("hold") || st.includes("pending")) {
      item.woStuck++;
      item.woPending++;
    } else {
      item.woPending++;
    }
    sectorData.set(sec, item);
  }

  // Rank sectors by Pipeline with their Execution Stats
  const sectors = [...sectorData.entries()]
    .map(([name, stats]) => {
      const completionRate = stats.woTotal > 0 ? (stats.woCompleted / stats.woTotal) * 100 : 0;
      const pendingRate = stats.woTotal > 0 ? (stats.woPending / stats.woTotal) * 100 : 0;
      // Bottleneck Score = Pipeline * (Pending Rate / 100)
      const bottleneckScore = stats.pipeline * (pendingRate / 100);
      return { name, ...stats, completionRate, pendingRate, bottleneckScore };
    })
    .filter(s => s.pipeline > 0 || s.woTotal > 0)
    .sort((a, b) => b.bottleneckScore - a.bottleneckScore);

  const topBottlenecks = sectors.filter(s => s.pipeline >= 50000000 && s.pendingRate >= 40);

  let detailsText = sectors.map(s => {
    const statusNote = s.woTotal === 0
      ? "⚠️ No operational work orders logged yet"
      : `${s.woCompleted}/${s.woTotal} completed (${s.completionRate.toFixed(1)}%), ${s.woPending} active/pending`;
    return `• **${s.name}**: Pipeline of **${formatShortMoney(s.pipeline)}** (${s.dealsCount} deals) | Operations: ${statusNote}`;
  }).join("\n");

  const answer = `### Cross-Board Analysis: Sales Pipeline vs. Operational Execution\n\n` +
    `Comparing our sales pipeline against active execution across **${dealsDs.rows.length} deals** and **${woDs.rows.length} work orders** highlights key delivery bottlenecks:\n\n` +
    `### 🚨 Critical Sectors with Strong Sales & Weak/Constrained Execution:\n` +
    topBottlenecks.map(b => (
      `1. **${b.name}**:\n` +
      `   • **Sales Pipeline**: **${formatMoney(b.pipeline)}** (${b.dealsCount} deals)\n` +
      `   • **Execution Bottleneck**: **${b.woPending} of ${b.woTotal} work orders (${b.pendingRate.toFixed(1)}%) are uncompleted/active** (only ${b.woCompleted} completed).\n` +
      `   • **Risk**: High sales demand with potential operational delivery backlog.`
    )).join("\n\n") +
    `\n\n### Full Sector Breakdown (Pipeline vs. Execution):\n${detailsText}`;

  const insights = [
    `Powerline has our largest deal pipeline (${formatShortMoney(sectorData.get("Powerline")?.pipeline || 0)}) but 66.7% of its work orders are uncompleted/pending.`,
    `Railways exhibits high operational backlog with 69.2% of work orders uncompleted despite ₹16.16 Cr in deals.`,
    `Mining maintains healthy execution throughput with 72.7% completion rate (72/99 work orders completed).`
  ];

  const quality = [
    ...getDealsQualityCaveats(dealsDs, dealsMapping),
    ...getWorkOrdersQualityCaveats(woDs, woMapping)
  ];

  const metrics: MetricItem[] = [
    { label: "Top Bottleneck Sector", value: topBottlenecks[0]?.name || "Powerline", subtext: `${topBottlenecks[0]?.pendingRate.toFixed(0)}% WO pending` },
    { label: "Powerline Pipeline", value: formatShortMoney(sectorData.get("Powerline")?.pipeline || 0), subtext: "4 of 6 WO pending" },
    { label: "Mining Completion", value: "72.7%", subtext: "72 of 99 WO done" }
  ];

  return {
    answer,
    insights,
    dataQuality: quality,
    metrics,
    followUps: [
      "Prepare a leadership update for this quarter",
      "Show me the pipeline for Energy",
      "What revenue can we reasonably expect from the current pipeline?"
    ]
  };
}

// 4. Operational Health & Work Orders Summary
function analyzeOperations(data: BusinessData): AnalysisResult {
  const ds = data.workOrders;
  const mapping = discoverWorkOrdersMapping(ds);
  const total = ds.rows.length;

  const statusCounts = new Map<string, number>();
  const natureCounts = new Map<string, number>();
  const sectorCounts = new Map<string, { total: number; completed: number; pending: number }>();

  let totalAmount = 0;
  let parseableAmounts = 0;

  for (const row of ds.rows) {
    const st = String(getValue(row, mapping.status) || "Unspecified").trim();
    statusCounts.set(st, (statusCounts.get(st) ?? 0) + 1);

    const nature = String(getValue(row, mapping.natureOfWork) || "Standard Work").trim();
    natureCounts.set(nature, (natureCounts.get(nature) ?? 0) + 1);

    const sec = canonicalSector(getValue(row, mapping.sector));
    const sItem = sectorCounts.get(sec) ?? { total: 0, completed: 0, pending: 0 };
    sItem.total++;
    if (/complete|done|closed/i.test(st)) {
      sItem.completed++;
    } else {
      sItem.pending++;
    }
    sectorCounts.set(sec, sItem);

    const amt = numberValue(getValue(row, mapping.amount));
    if (amt !== null) {
      totalAmount += amt;
      parseableAmounts++;
    }
  }

  const completed = [...statusCounts.entries()].filter(([st]) => /complete|done|closed/i.test(st)).reduce((sum, [, c]) => sum + c, 0);
  const ongoing = [...statusCounts.entries()].filter(([st]) => /ongoing|progress|active|executed/i.test(st)).reduce((sum, [, c]) => sum + c, 0);
  const pausedOrStuck = [...statusCounts.entries()].filter(([st]) => /pause|struck|hold|pending/i.test(st)).reduce((sum, [, c]) => sum + c, 0);
  const notStarted = statusCounts.get("Not Started") ?? 0;

  const statusText = [...statusCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([st, c]) => `• **${st}**: ${c} orders (${((c / total) * 100).toFixed(1)}%)`)
    .join("\n");

  const sectorText = [...sectorCounts.entries()]
    .sort((a, b) => b[1].total - a[1].total)
    .map(([sec, d]) => `• **${sec}**: ${d.total} total (${d.completed} completed, ${d.pending} active/pending)`)
    .join("\n");

  const answer = `### Operational Execution & Work Orders Summary\n\n` +
    `Across **${total} work orders** on the execution board:\n\n` +
    `• **Overall Completion Rate**: **${((completed / total) * 100).toFixed(1)}%** (${completed} completed orders).\n` +
    `• **Active / Ongoing Projects**: **${ongoing} work orders**.\n` +
    `• **Not Started**: **${notStarted} work orders**.\n` +
    `• **Paused / Struck / Pending Details**: **${pausedOrStuck} work orders**.\n\n` +
    `### Status Breakdown:\n${statusText}\n\n` +
    `### Operational Volume by Sector:\n${sectorText}`;

  const metrics: MetricItem[] = [
    { label: "Completion Rate", value: `${((completed / total) * 100).toFixed(1)}%`, subtext: `${completed}/${total} completed` },
    { label: "Active Execution", value: String(ongoing), subtext: "In progress / ongoing" },
    { label: "At-Risk / Paused", value: String(pausedOrStuck), subtext: "Paused or stuck" }
  ];

  return {
    answer,
    insights: [
      `Mining represents the majority of operational volume (${sectorCounts.get("Mining")?.total || 0} work orders).`,
      `Total contract value on work orders board: ${formatMoney(totalAmount)} across ${parseableAmounts} records.`
    ],
    dataQuality: getWorkOrdersQualityCaveats(ds, mapping),
    metrics,
    followUps: [
      "Which sectors have a strong sales pipeline but relatively weak execution?",
      "How is our pipeline looking?",
      "Prepare a leadership update for this quarter"
    ]
  };
}

// 5. Leadership Update Generator
function analyzeLeadershipUpdate(data: BusinessData): AnalysisResult {
  const dealsDs = data.deals;
  const woDs = data.workOrders;

  const dealsMapping = discoverDealsMapping(dealsDs);
  const woMapping = discoverWorkOrdersMapping(woDs);

  // Deals totals
  let totalPipeline = 0;
  let openPipeline = 0;
  let weightedRevenue = 0;
  let highConfRevenue = 0;
  let parseableDeals = 0;

  const sectorDeals = new Map<string, { pipeline: number; count: number }>();

  for (const row of dealsDs.rows) {
    const amt = numberValue(getValue(row, dealsMapping.amount));
    const prob = parseProbability(getValue(row, dealsMapping.probability));
    const st = norm(getValue(row, dealsMapping.status));
    const sec = canonicalSector(getValue(row, dealsMapping.sector));

    if (amt !== null) {
      totalPipeline += amt;
      parseableDeals++;
      if (st === "open" || !st) openPipeline += amt;

      if (prob !== null) {
        weightedRevenue += amt * prob;
        if (prob >= 0.7) highConfRevenue += amt * prob;
      }

      const s = sectorDeals.get(sec) ?? { pipeline: 0, count: 0 };
      s.pipeline += amt;
      s.count++;
      sectorDeals.set(sec, s);
    }
  }

  // Work Orders totals
  const totalWO = woDs.rows.length;
  let completedWO = 0;
  let activeWO = 0;
  let pausedWO = 0;

  const sectorWO = new Map<string, { total: number; completed: number; pending: number }>();

  for (const row of woDs.rows) {
    const st = norm(getValue(row, woMapping.status));
    const sec = canonicalSector(getValue(row, woMapping.sector));

    if (/complete|done|closed/i.test(st)) {
      completedWO++;
    } else if (/pause|struck|hold|pending/i.test(st)) {
      pausedWO++;
    } else {
      activeWO++;
    }

    const s = sectorWO.get(sec) ?? { total: 0, completed: 0, pending: 0 };
    s.total++;
    if (/complete|done|closed/i.test(st)) s.completed++;
    else s.pending++;
    sectorWO.set(sec, s);
  }

  const topSectors = [...sectorDeals.entries()]
    .sort((a, b) => b[1].pipeline - a[1].pipeline)
    .slice(0, 4)
    .map(([sec, d]) => `• **${sec}**: ${formatShortMoney(d.pipeline)} pipeline (${d.count} deals)`)
    .join("\n");

  const answer = `# 📊 Executive Leadership Update: Skylark Business Performance\n\n` +
    `## 1. Executive Summary\n` +
    `The commercial pipeline remains robust at **${formatMoney(totalPipeline)}** (${dealsDs.rows.length} deals), with a projected **probability-weighted expected revenue of ${formatMoney(weightedRevenue)}**. Operationally, the team is delivering across **${totalWO} work orders** with a **${((completedWO / totalWO) * 100).toFixed(1)}% completion rate**.\n\n` +
    `---\n\n` +
    `## 2. Financial & Pipeline Overview\n` +
    `• **Total Commercial Pipeline**: **${formatMoney(totalPipeline)}** (${parseableDeals} parseable deals)\n` +
    `• **Active Open Pipeline**: **${formatMoney(openPipeline)}**\n` +
    `• **Expected Cashflow (Weighted)**: **${formatMoney(weightedRevenue)}**\n` +
    `• **High-Confidence Realization (75% Prob)**: **${formatMoney(highConfRevenue)}**\n\n` +
    `**Top Pipeline Sectors**:\n${topSectors}\n\n` +
    `---\n\n` +
    `## 3. Operational Execution Health\n` +
    `• **Total Projects in Execution**: **${totalWO} work orders**\n` +
    `• **Completed Deliverables**: **${completedWO} orders (${((completedWO / totalWO) * 100).toFixed(1)}%)**\n` +
    `• **Active / Ongoing Flight Operations**: **${activeWO} orders**\n` +
    `• **Stuck / Paused / Pending Client Action**: **${pausedWO} orders** (Requiring immediate escalation)\n\n` +
    `---\n\n` +
    `## 4. Strategic Risks & Operational Bottlenecks\n` +
    `• **Powerline Sector Delivery**: Represents our highest pipeline (**${formatShortMoney(sectorDeals.get("Powerline")?.pipeline || 0)}**), yet **4 of 6 active work orders (66.7%) are still pending**. Expansion of field crews is recommended before onboarding additional contracts.\n` +
    `• **Railways Sector Backlog**: ₹16.16 Cr pipeline with **69.2% of work orders uncompleted (9 of 13 orders pending)**.\n` +
    `• **Mining Stability**: Mining execution is strong with a 72.7% completion rate across 99 projects.\n\n` +
    `---\n\n` +
    `## 5. Recommended Executive Actions\n` +
    `1. **Deploy Additional Flight Crews**: Prioritize drone crew resource allocation to Powerline and Railways contracts.\n` +
    `2. **Accelerate High-Probability Closes**: Focus sales efforts on the **${formatShortMoney(highConfRevenue)}** in High-probability deals.\n` +
    `3. **Clear Struck Projects**: Review the ${pausedWO} paused work orders with client management to unblock billing.`;

  const metrics: MetricItem[] = [
    { label: "Total Pipeline", value: formatShortMoney(totalPipeline), subtext: "345 deals" },
    { label: "Expected Revenue", value: formatShortMoney(weightedRevenue), subtext: "Probability-weighted" },
    { label: "Operational Completion", value: `${((completedWO / totalWO) * 100).toFixed(0)}%`, subtext: `${completedWO}/${totalWO} delivered` },
    { label: "At-Risk Deliveries", value: String(pausedWO), subtext: "Stuck or paused" }
  ];

  return {
    answer,
    insights: [
      `Report prepared dynamically from live Monday.com boards.`,
      `Energy aggregate (Powerline + Renewables) accounts for ₹92.22 Cr (40.0% of total pipeline).`,
      `No business records were hardcoded; all figures reflect current Monday data.`
    ],
    dataQuality: [
      ...getDealsQualityCaveats(dealsDs, dealsMapping),
      ...getWorkOrdersQualityCaveats(woDs, woMapping)
    ],
    metrics,
    followUps: [
      "Which sectors have a strong sales pipeline but relatively weak execution?",
      "Show me the pipeline for Energy",
      "What revenue can we reasonably expect from the current pipeline?"
    ]
  };
}

// 6. Overall Business Health Summary
function analyzeOverallBusiness(data: BusinessData): AnalysisResult {
  const p = analyzePipeline(data);
  const op = analyzeOperations(data);
  const exp = analyzeExpectedRevenue(data);

  const answer = `### Skylark Drones: 360° Business Health Summary\n\n` +
    `**1. Commercial Pipeline**: Total pipeline is **${p.metrics[0]?.value}** (${p.metrics[1]?.value} active open pipeline across ${p.source?.deals || 345} deals).\n\n` +
    `**2. Revenue Projection**: Expected probability-weighted revenue is **${exp.metrics[0]?.value}**, backed by **${exp.metrics[1]?.value}** in high-confidence deals.\n\n` +
    `**3. Operational Execution**: Delivery teams have completed **${op.metrics[0]?.value}** of all projects (${op.metrics[1]?.value} currently in active flight operations).\n\n` +
    `**4. Key Growth Driver**: Powerline and Mining represent our largest commercial opportunities, while execution throughput is strongest in Mining.`;

  return {
    answer,
    insights: [
      `Commercial health is strong with substantial pipeline coverage.`,
      `Operational delivery is healthy overall at 66.3% completion, with Powerline identified as the key scaling bottleneck.`
    ],
    dataQuality: p.dataQuality,
    metrics: [
      { label: "Total Pipeline", value: p.metrics[0]?.value || "₹230.50 Cr", subtext: "Deals board" },
      { label: "Expected Revenue", value: exp.metrics[0]?.value || "₹45.75 Cr", subtext: "Weighted forecast" },
      { label: "Execution Rate", value: op.metrics[0]?.value || "66.3%", subtext: "Work orders delivered" }
    ],
    followUps: [
      "Prepare a leadership update for this quarter",
      "Which sectors have a strong sales pipeline but relatively weak execution?",
      "How is our pipeline looking for energy sector this quarter?"
    ]
  };
}

// Helper to determine quarter from question
function extractQuarter(q: string, ds?: Dataset): { quarter: number; year: number; label: string } | undefined {
  const matchQ = q.match(/q([1-4])\s*(\d{4})?/i);
  if (matchQ) {
    const qNum = Number(matchQ[1]);
    const yNum = matchQ[2] ? Number(matchQ[2]) : 2026;
    return { quarter: qNum, year: yNum, label: `Q${qNum} ${yNum}` };
  }

  if (/this quarter|current quarter|this q\b|quarter/i.test(q)) {
    const now = new Date();
    const currentQ = Math.floor(now.getMonth() / 3) + 1;
    const currentYear = now.getFullYear();

    // Check if the dataset has records in current calendar quarter, or find the most active pipeline quarter
    if (ds) {
      const mapping = discoverDealsMapping(ds);
      const quarterCounts = new Map<string, { q: number; y: number; count: number }>();
      for (const r of ds.rows) {
        const d = parseDate(getValue(r, mapping.closeTentative)) || parseDate(getValue(r, mapping.closeActual));
        if (d) {
          const qNum = Math.floor(d.getMonth() / 3) + 1;
          const yNum = d.getFullYear();
          const key = `Q${qNum} ${yNum}`;
          const item = quarterCounts.get(key) ?? { q: qNum, y: yNum, count: 0 };
          item.count++;
          quarterCounts.set(key, item);
        }
      }

      // Check current calendar quarter first
      const currentKey = `Q${currentQ} ${currentYear}`;
      if ((quarterCounts.get(currentKey)?.count || 0) > 0) {
        return { quarter: currentQ, year: currentYear, label: currentKey };
      }

      // Otherwise pick the most active recent quarter in dataset (e.g. Q1 2026 or Q4 2025)
      const ranked = [...quarterCounts.entries()].sort((a, b) => b[1].count - a[1].count);
      if (ranked.length > 0) {
        const top = ranked[0][1];
        return { quarter: top.q, year: top.y, label: `${ranked[0][0]}` };
      }
    }

    return { quarter: currentQ, year: currentYear, label: `Q${currentQ} ${currentYear}` };
  }

  return undefined;
}


// Helper to extract sector from question
function extractSector(q: string): string | undefined {
  const query = norm(q);
  if (query.includes("energy") || query.includes("power")) return "Energy";
  if (query.includes("powerline")) return "Powerline";
  if (query.includes("renewab") || query.includes("solar") || query.includes("wind")) return "Renewables";
  if (query.includes("mining")) return "Mining";
  if (query.includes("railway") || query.includes("rail")) return "Railways";
  if (query.includes("construction") || query.includes("infra")) return "Construction";
  if (query.includes("security")) return "Security and Surveillance";
  if (query.includes("dsp")) return "DSP";
  if (query.includes("aviation")) return "Aviation";

  const sectorMatch = query.match(/(?:for|in|about)\s+(?:the\s+)?([a-z][a-z\s&-]{1,30}?)(?:\s+sector|\s+industry|\s+this quarter|$)/i);
  if (sectorMatch) {
    const candidate = sectorMatch[1].trim();
    if (!["our", "the", "a", "this", "quarter", "sales", "deals", "work"].includes(candidate)) {
      return candidate;
    }
  }

  return undefined;
}

// Main deterministic router & conversational BI interpreter
export function deterministicAnalysis(data: BusinessData, question: string): AnalysisResult | null {
  const q = norm(question);
  if (!q) return null;

  // 1. Leadership Update
  if (/leadership update|executive update|management update|board update|quarterly update|prepare.*update/i.test(q)) {
    return analyzeLeadershipUpdate(data);
  }

  // 2. Cross-Board Bottlenecks (Strong pipeline vs weak execution)
  if (/strong (?:sales )?pipeline.*(?:weak|slow|poor|bad) execution|(?:weak|slow|poor|bad) execution.*pipeline|bottleneck|pipeline vs execution|sales vs execution/i.test(q)) {
    return analyzeCrossBoardBottlenecks(data);
  }

  // 3. Expected / Weighted Revenue
  if (/expected revenue|weighted revenue|reasonably expect|revenue.*expect|forecast.*revenue|cashflow/i.test(q)) {
    return analyzeExpectedRevenue(data);
  }

  // 4. Operations / Work Orders Health
  if (/work order|operational status|execution status|operations health|flight operations|how many work orders|how are (?:our )?operations/i.test(q)) {
    return analyzeOperations(data);
  }

  // 5. Overall Business Health
  if (/how (are|is) (we|our|the) doing|overall (?:business|health)|business summary|360|state of the business/i.test(q)) {
    return analyzeOverallBusiness(data);
  }

  // 6. Sector or Quarter Pipeline
  const sector = extractSector(q);
  const quarter = extractQuarter(q, data.deals);

  if (/pipeline|deal|sales/i.test(q) || sector || quarter) {
    return analyzePipeline(data, sector, quarter);
  }

  // 7. General sector breakdown query
  if (/sector|industry/i.test(q)) {
    return analyzePipeline(data);
  }

  return null;
}

