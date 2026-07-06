import { config } from "../config.js";
import type { Filters } from "../types.js";

type SummaryRequest = {
  filters: Filters;
  rows: Record<string, unknown>[];
};

export async function summarize({ filters, rows }: SummaryRequest) {
  if (!rows.length) {
    return {
      source: "deterministic" as const,
      summary: "No rows returned for the selected filters."
    };
  }

  if (hasAzureOpenAIConfig()) {
    return {
      source: "azure-openai" as const,
      summary: await summarizeWithAzureOpenAI(filters, rows)
    };
  }

  return {
    source: "deterministic" as const,
    summary: deterministicSummary(filters, rows)
  };
}

function deterministicSummary(filters: Filters, rows: Record<string, unknown>[]) {
  const activeFilters = Object.entries(filters)
    .filter(([, value]) => value)
    .map(([key, value]) => `${key}: ${value}`)
    .join(", ");

  const numericTotals = new Map<string, number>();

  for (const row of rows) {
    for (const [key, value] of Object.entries(row)) {
      if (typeof value === "number" && Number.isFinite(value)) {
        numericTotals.set(key, (numericTotals.get(key) || 0) + value);
      }
    }
  }

  const totals = [...numericTotals.entries()]
    .slice(0, 4)
    .map(([key, value]) => `${key}: ${round(value)}`)
    .join("; ");

  const filterText = activeFilters ? ` under ${activeFilters}` : "";
  const totalsText = totals ? ` Main totals are ${totals}.` : "";

  return `${rows.length} analytics rows returned${filterText}.${totalsText}`;
}

async function summarizeWithAzureOpenAI(filters: Filters, rows: Record<string, unknown>[]) {
  const endpoint = config.azureOpenAI.endpoint.replace(/\/$/, "");
  const deployment = encodeURIComponent(config.azureOpenAI.deployment);
  const apiVersion = encodeURIComponent(config.azureOpenAI.apiVersion);
  const url = `${endpoint}/openai/deployments/${deployment}/chat/completions?api-version=${apiVersion}`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "api-key": config.azureOpenAI.apiKey,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      messages: [
        {
          role: "system",
          content:
            "You summarize commissioning analytics for internal engineering users. Use only the supplied rows. Do not invent counts or KPI values."
        },
        {
          role: "user",
          content: JSON.stringify({
            filters,
            rows: rows.slice(0, 100)
          })
        }
      ],
      temperature: 0.2,
      max_tokens: 500
    })
  });

  const body = (await response.json().catch(() => ({}))) as {
    choices?: Array<{ message?: { content?: string } }>;
    error?: { message?: string };
  };

  if (!response.ok) {
    throw new Error(body.error?.message || `Azure OpenAI summary failed with HTTP ${response.status}`);
  }

  return body.choices?.[0]?.message?.content || "No summary returned.";
}

function hasAzureOpenAIConfig() {
  return Boolean(
    config.azureOpenAI.endpoint &&
      config.azureOpenAI.apiKey &&
      config.azureOpenAI.deployment &&
      config.azureOpenAI.apiVersion
  );
}

function round(value: number) {
  return Math.round(value * 100) / 100;
}

