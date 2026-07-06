import type { ComputedInsight } from "../types.js";

export type ComputedAnalyticsResult = {
  source: "computed";
  rowCount: number;
  insights: ComputedInsight[];
  pareto: Array<{
    category: string;
    value: number;
    cumulativePercent: number;
  }>;
  trend: {
    metric: string;
    slope: number;
    direction: "up" | "down" | "flat" | "unknown";
    points: number;
  };
  movingAverage: Array<{
    label: string;
    value: number;
  }>;
  bottleneckScores: Array<{
    label: string;
    score: number;
  }>;
};

export function computeAnalytics(rows: Record<string, unknown>[]): ComputedAnalyticsResult {
  const numericColumns = findNumericColumns(rows);
  const labelColumn = findLabelColumn(rows);
  const primaryMetric = pickPrimaryMetric(numericColumns);
  const pareto = computePareto(rows, labelColumn, primaryMetric);
  const trend = computeTrend(rows, primaryMetric);
  const movingAverage = computeMovingAverage(rows, primaryMetric);
  const bottleneckScores = computeBottleneckScores(rows, labelColumn);

  return {
    source: "computed",
    rowCount: rows.length,
    insights: buildInsights(rows, pareto, trend, bottleneckScores, primaryMetric),
    pareto,
    trend,
    movingAverage,
    bottleneckScores
  };
}

function buildInsights(
  rows: Record<string, unknown>[],
  pareto: ComputedAnalyticsResult["pareto"],
  trend: ComputedAnalyticsResult["trend"],
  bottleneckScores: ComputedAnalyticsResult["bottleneckScores"],
  primaryMetric: string
) {
  const insights: ComputedInsight[] = [
    {
      label: "Rows Analyzed",
      value: String(rows.length),
      severity: rows.length ? "info" : "warning",
      explanation: rows.length
        ? "The deterministic analytics layer used the current query rows."
        : "Run a dataset query before computing analytics."
    }
  ];

  if (pareto[0]) {
    insights.push({
      label: "Largest Contributor",
      value: `${pareto[0].category} (${round(pareto[0].value)})`,
      severity: pareto[0].cumulativePercent >= 60 ? "critical" : "warning",
      explanation: `Top contributor by ${primaryMetric || "detected metric"} using app-side Pareto analysis.`
    });
  }

  if (trend.direction !== "unknown") {
    insights.push({
      label: "Trend Direction",
      value: trend.direction,
      severity: trend.direction === "up" ? "warning" : "info",
      explanation: `Slope ${round(trend.slope)} calculated from ${trend.points} ordered points.`
    });
  }

  if (bottleneckScores[0]) {
    insights.push({
      label: "Bottleneck Candidate",
      value: `${bottleneckScores[0].label} (${round(bottleneckScores[0].score)})`,
      severity: bottleneckScores[0].score >= 75 ? "critical" : "warning",
      explanation: "Score blends issue volume, age, blocked counts, and open counts when those fields are present."
    });
  }

  return insights;
}

function computePareto(rows: Record<string, unknown>[], labelColumn: string, metricColumn: string) {
  if (!labelColumn || !metricColumn) {
    return [];
  }

  const totals = new Map<string, number>();

  for (const row of rows) {
    const label = String(row[labelColumn] ?? "Unspecified");
    const value = toFiniteNumber(row[metricColumn], 0);
    totals.set(label, (totals.get(label) || 0) + value);
  }

  const sorted = [...totals.entries()]
    .map(([category, value]) => ({ category, value }))
    .sort((left, right) => right.value - left.value)
    .slice(0, 10);

  const grandTotal = sorted.reduce((sum, item) => sum + item.value, 0);
  let running = 0;

  return sorted.map((item) => {
    running += item.value;
    return {
      ...item,
      cumulativePercent: grandTotal ? round((running / grandTotal) * 100) : 0
    };
  });
}

function computeTrend(rows: Record<string, unknown>[], metricColumn: string): ComputedAnalyticsResult["trend"] {
  const values = rows.map((row) => toNumber(row[metricColumn])).filter((value) => Number.isFinite(value));

  if (values.length < 2 || !metricColumn) {
    return {
      metric: metricColumn,
      slope: 0,
      direction: "unknown",
      points: values.length
    };
  }

  const n = values.length;
  const meanX = (n - 1) / 2;
  const meanY = values.reduce((sum, value) => sum + value, 0) / n;
  const numerator = values.reduce((sum, value, index) => sum + (index - meanX) * (value - meanY), 0);
  const denominator = values.reduce((sum, _value, index) => sum + (index - meanX) ** 2, 0);
  const slope = denominator ? numerator / denominator : 0;

  return {
    metric: metricColumn,
    slope,
    direction: Math.abs(slope) < 0.01 ? "flat" : slope > 0 ? "up" : "down",
    points: values.length
  };
}

function computeMovingAverage(rows: Record<string, unknown>[], metricColumn: string) {
  const windowSize = 3;
  const points = rows
    .map((row, index) => ({
      label: String(row.Month || row.Date || row.Name || `Point ${index + 1}`),
      value: toNumber(row[metricColumn])
    }))
    .filter((point) => Number.isFinite(point.value));

  return points
    .map((point, index) => {
      const start = Math.max(0, index - windowSize + 1);
      const window = points.slice(start, index + 1).map((item) => item.value);
      const average = window.reduce((sum, item) => sum + item, 0) / window.length;

      return {
        label: point.label,
        value: round(average)
      };
    })
    .slice(0, 12);
}

function computeBottleneckScores(rows: Record<string, unknown>[], labelColumn: string) {
  return rows
    .map((row, index) => {
      const issueCount = firstNumeric(row, ["Issue Count", "Open Issues", "Blocked Issues"]);
      const age = firstNumeric(row, ["Average Age Days", "Average Issue Age Days", "Average Resolution Days"]);
      const blocked = firstNumeric(row, ["Blocked Issues"]);
      const open = firstNumeric(row, ["Open Issues"]);
      const score = issueCount * 2 + age * 1.5 + blocked * 3 + open;

      return {
        label: String(row[labelColumn] ?? row.Category ?? row.Status ?? `Row ${index + 1}`),
        score: round(score)
      };
    })
    .filter((item) => item.score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, 10);
}

function findNumericColumns(rows: Record<string, unknown>[]) {
  const firstRow = rows[0] || {};

  return Object.keys(firstRow).filter((key) => rows.some((row) => Number.isFinite(toNumber(row[key]))));
}

function findLabelColumn(rows: Record<string, unknown>[]) {
  const firstRow = rows[0] || {};
  const preferred = ["ProjectName", "Project", "VendorName", "Vendor", "Category", "Status", "Phase", "Month"];
  const keys = Object.keys(firstRow);

  return preferred.find((key) => keys.includes(key)) || keys.find((key) => typeof firstRow[key] === "string") || "";
}

function pickPrimaryMetric(numericColumns: string[]) {
  const preferred = [
    "Issue Count",
    "Open Issues",
    "Blocked Issues",
    "Average Age Days",
    "Average Resolution Days",
    "Closure Rate",
    "Commissioning Health Score"
  ];

  return preferred.find((key) => numericColumns.includes(key)) || numericColumns[0] || "";
}

function firstNumeric(row: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = toNumber(row[key]);

    if (Number.isFinite(value)) {
      return value;
    }
  }

  return 0;
}

function toNumber(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string") {
    const normalized = value.replace(/,/g, "").trim();

    if (!normalized) {
      return Number.NaN;
    }

    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : Number.NaN;
  }

  return Number.NaN;
}

function toFiniteNumber(value: unknown, fallback: number) {
  const parsed = toNumber(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function round(value: number) {
  return Math.round(value * 100) / 100;
}
