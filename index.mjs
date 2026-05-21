#!/usr/bin/env node
/**
 * DataForSEO MCP Server (stdio, no external deps)
 * Tools: keyword_search_volume, keyword_ideas, keyword_ad_traffic, get_locations
 *
 * Config via env vars:
 *   DATAFORSEO_LOGIN     — your DataForSEO account email
 *   DATAFORSEO_PASSWORD  — your DataForSEO API password
 *   DATAFORSEO_LOCATION  — numeric location code (default: 1009756 = Japan)
 *   DATAFORSEO_LANGUAGE  — language code (default: "ja")
 */

const LOGIN    = process.env.DATAFORSEO_LOGIN    ?? "";
const PASSWORD = process.env.DATAFORSEO_PASSWORD ?? "";
const AUTH     = "Basic " + Buffer.from(`${LOGIN}:${PASSWORD}`).toString("base64");
const BASE_URL = "https://api.dataforseo.com";

const LOCATION_CODE = Number(process.env.DATAFORSEO_LOCATION ?? 1009756);
const LANGUAGE_CODE = process.env.DATAFORSEO_LANGUAGE ?? "ja";

if (!LOGIN || !PASSWORD) {
  process.stderr.write("ERROR: DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD env vars are required\n");
  process.exit(1);
}

async function dfsPost(path, body) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: { Authorization: AUTH, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok || json.status_code !== 20000) {
    throw new Error(`API error ${json.status_code}: ${json.status_message}`);
  }
  return json;
}

async function dfsGet(path) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { Authorization: AUTH },
  });
  const json = await res.json();
  if (!res.ok || json.status_code !== 20000) {
    throw new Error(`API error ${json.status_code}: ${json.status_message}`);
  }
  return json;
}

// ── Tool implementations ──────────────────────────────────────────

async function keywordSearchVolume({ keywords }) {
  const res = await dfsPost("/v3/keywords_data/google_ads/search_volume/live", [{
    keywords,
    location_code: LOCATION_CODE,
    language_code: LANGUAGE_CODE,
    sort_by: "search_volume",
  }]);
  const results = res.tasks?.[0]?.result ?? [];
  const credits  = res.tasks?.[0]?.cost ?? "?";

  const rows = results.map((r) => ({
    keyword:          r.keyword,
    avg_monthly_vol:  r.search_volume,
    competition:      r.competition,
    cpc_usd:          r.cpc,
    bid_low_usd:      r.low_top_of_page_bid,
    bid_high_usd:     r.high_top_of_page_bid,
    monthly_trend:    r.monthly_searches?.slice(-12).reverse().map((m) => ({
      year: m.year, month: m.month, volume: m.search_volume,
    })),
  }));

  return { credits_used: credits, results: rows };
}

async function keywordIdeas({ keywords, limit = 30 }) {
  const res = await dfsPost("/v3/keywords_data/google_ads/keywords_for_keywords/live", [{
    keywords: keywords.slice(0, 20),
    location_code: LOCATION_CODE,
    language_code: LANGUAGE_CODE,
    sort_by: "search_volume",
  }]);
  const all    = res.tasks?.[0]?.result ?? [];
  const shown  = all.slice(0, limit);
  const credits = res.tasks?.[0]?.cost ?? "?";

  const rows = shown.map((r) => ({
    keyword:         r.keyword,
    avg_monthly_vol: r.search_volume,
    competition:     r.competition,
    cpc_usd:         r.cpc,
    bid_high_usd:    r.high_top_of_page_bid,
  }));

  return { credits_used: credits, total_ideas: all.length, shown: shown.length, results: rows };
}

async function getLocations({ search }) {
  const json = await dfsGet("/v3/keywords_data/google_ads/locations");
  const all = json.tasks?.[0]?.result ?? [];
  const q = search?.toLowerCase() ?? "";
  const matches = q
    ? all.filter((l) => l.location_name?.toLowerCase().includes(q) || l.country_iso_code?.toLowerCase().includes(q))
    : all;
  return matches.slice(0, 20).map((l) => ({
    location_code: l.location_code,
    location_name: l.location_name,
    country_iso_code: l.country_iso_code,
    location_type: l.location_type,
  }));
}

async function keywordAdTraffic({ keywords, bid_jpy = 500 }) {
  const res = await dfsPost("/v3/keywords_data/google_ads/ad_traffic_by_keywords/live", [{
    keywords,
    location_code: LOCATION_CODE,
    language_code: LANGUAGE_CODE,
    bid:           bid_jpy,
    match:         "broad",
    date_interval: "next_month",
  }]);
  const results = res.tasks?.[0]?.result ?? [];
  const credits  = res.tasks?.[0]?.cost ?? "?";
  const isAgg    = results.length === 1 && results[0].keyword == null;

  const rows = results.map((r) => ({
    keyword:        isAgg ? `[All ${keywords.length} keywords combined]` : r.keyword,
    est_clicks_mo:  r.clicks != null ? Math.round(r.clicks) : null,
    avg_cpc_usd:    r.average_cpc,
    est_cost_usd:   r.cost,
  }));

  return { credits_used: credits, bid_jpy, results: rows };
}

// ── Tool registry ─────────────────────────────────────────────────

const TOOLS = [
  {
    name: "get_locations",
    description: "Search for DataForSEO location codes by country or city name. Use this to look up the location_code before calling keyword tools when the user mentions a specific country or region.",
    inputSchema: {
      type: "object",
      properties: {
        search: {
          type: "string",
          description: "Country or city name to search for (e.g. \"Japan\", \"United States\", \"London\"). Leave empty to list the first 20 locations.",
        },
      },
      required: [],
    },
  },
  {
    name: "keyword_search_volume",
    description: "Get monthly search volume, competition level, and CPC data for keywords via Google Ads (DataForSEO).",
    inputSchema: {
      type: "object",
      properties: {
        keywords: {
          type: "array",
          items: { type: "string" },
          description: "List of keywords to look up (e.g. [\"パーソナルカラー診断\", \"骨格診断\"])",
        },
      },
      required: ["keywords"],
    },
  },
  {
    name: "keyword_ideas",
    description: "Get related keyword ideas and their search volumes from seed keywords (DataForSEO keywords_for_keywords). Returns up to 30 ideas by default, sorted by search volume.",
    inputSchema: {
      type: "object",
      properties: {
        keywords: {
          type: "array",
          items: { type: "string" },
          description: "Seed keywords to expand from (up to 20)",
        },
        limit: {
          type: "number",
          description: "Max number of ideas to return (default 30)",
        },
      },
      required: ["keywords"],
    },
  },
  {
    name: "keyword_ad_traffic",
    description: "Estimate Google Ads traffic (clicks, cost) for keywords at a given CPC bid for next month (DataForSEO ad_traffic_by_keywords).",
    inputSchema: {
      type: "object",
      properties: {
        keywords: {
          type: "array",
          items: { type: "string" },
          description: "Keywords to estimate ad traffic for",
        },
        bid_jpy: {
          type: "number",
          description: "Max CPC bid in Japanese Yen (default 500)",
        },
      },
      required: ["keywords"],
    },
  },
];

// ── JSON-RPC / MCP stdio transport ────────────────────────────────

function send(obj) {
  process.stdout.write(JSON.stringify(obj) + "\n");
}

function success(id, result) {
  send({ jsonrpc: "2.0", id, result });
}

function error(id, code, message) {
  send({ jsonrpc: "2.0", id, error: { code, message } });
}

async function handleMessage(msg) {
  const { id, method, params } = msg;

  if (method === "initialize") {
    return success(id, {
      protocolVersion: "2024-11-05",
      capabilities: { tools: {} },
      serverInfo: { name: "dataforseo", version: "1.0.0" },
    });
  }

  if (method === "notifications/initialized") return;

  if (method === "tools/list") {
    return success(id, { tools: TOOLS });
  }

  if (method === "tools/call") {
    const { name, arguments: args } = params;
    try {
      let data;
      if (name === "keyword_search_volume")  data = await keywordSearchVolume(args);
      else if (name === "keyword_ideas")     data = await keywordIdeas(args);
      else if (name === "keyword_ad_traffic") data = await keywordAdTraffic(args);
      else if (name === "get_locations")     data = await getLocations(args);
      else return error(id, -32601, `Unknown tool: ${name}`);

      return success(id, {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      });
    } catch (e) {
      return success(id, {
        content: [{ type: "text", text: `Error: ${e.message}` }],
        isError: true,
      });
    }
  }

  if (id != null) {
    error(id, -32601, `Method not found: ${method}`);
  }
}

// ── Main loop ─────────────────────────────────────────────────────

let buf = "";
let pending = 0;
let stdinEnded = false;

process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buf += chunk;
  const lines = buf.split("\n");
  buf = lines.pop();
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const msg = JSON.parse(trimmed);
      pending++;
      handleMessage(msg).finally(() => {
        pending--;
        if (stdinEnded && pending === 0) process.exit(0);
      });
    } catch {
      // malformed JSON — ignore
    }
  }
});

process.stdin.on("end", () => {
  stdinEnded = true;
  if (pending === 0) process.exit(0);
});

process.stderr.write("DataForSEO MCP server ready\n");
