# DataForSEO MCP Server

A zero-dependency MCP (Model Context Protocol) server that connects Claude Code to [DataForSEO's Google Ads keyword APIs](https://docs.dataforseo.com/v3/keywords_data/google_ads/). Gives Claude three keyword research tools usable directly in conversation.

## Tools

| Tool | What it does |
|------|-------------|
| `get_locations` | Search for location codes by country or city name — use this first when targeting a specific market |
| `keyword_search_volume` | Monthly search volume, competition, and CPC for a list of keywords |
| `keyword_ideas` | Related keyword suggestions expanded from seed keywords (up to 30 results) |
| `keyword_ad_traffic` | Estimated Google Ads clicks and cost at a given CPC bid for next month |

---

## Setup

### Step 1 — Get a DataForSEO account

1. Sign up at [dataforseo.com](https://dataforseo.com)
2. Go to **Dashboard → API Access** and copy your **Login (email)** and **Password**

---

### Step 2 — Download the server file

Clone this repo or download `index.mjs` to a permanent location on your machine:

```bash
git clone https://github.com/homivik/mcp-dataforseo.git ~/mcp-dataforseo
```

---

### Step 3 — Add to Claude Code settings

Open your Claude Code settings file:

- **Mac/Linux:** `~/.claude/settings.json`
- **Windows:** `%APPDATA%\Claude\settings.json`

Add the `mcpServers` block (or merge into it if it already exists):

```json
{
  "mcpServers": {
    "dataforseo": {
      "command": "node",
      "args": ["/Users/YOUR_USERNAME/mcp-dataforseo/index.mjs"],
      "env": {
        "DATAFORSEO_LOGIN": "you@example.com",
        "DATAFORSEO_PASSWORD": "your-api-password"
      }
    }
  }
}
```

> Replace `/Users/YOUR_USERNAME/mcp-dataforseo/index.mjs` with the actual path where you cloned the repo.

---

### Step 4 — Restart Claude Code

Quit and reopen Claude Code (or reload the window). You should see `dataforseo` appear in your MCP tools list.

---

### Step 5 — Test it

In Claude Code, try:

```
What's the search volume for パーソナルカラー診断 and 骨格診断?
```

Claude will automatically call the `keyword_search_volume` tool and return the data.

---

## Configuration

### Finding your location code

Use the `get_locations` tool directly in Claude — just say something like *"what's the location code for South Korea?"* and Claude will call it automatically.

You can also query the DataForSEO API directly:
```
GET https://api.dataforseo.com/v3/keywords_data/google_ads/locations
```
(requires Basic Auth with your login:password)

Common codes: Japan = `1009756`, United States = `2840`, United Kingdom = `2826`, South Korea = `1009775`.

---

The server defaults to **Japan / Japanese**. You can override via env vars:

| Env var | Default | Description |
|---------|---------|-------------|
| `DATAFORSEO_LOGIN` | *(required)* | Your DataForSEO account email |
| `DATAFORSEO_PASSWORD` | *(required)* | Your DataForSEO API password |
| `DATAFORSEO_LOCATION` | `1009756` (Japan) | [DataForSEO location code](https://api.dataforseo.com/v3/keywords_data/google_ads/locations) |
| `DATAFORSEO_LANGUAGE` | `ja` | Language code (e.g. `en`, `ja`, `ko`) |

### Example: Switch to USA / English

```json
"env": {
  "DATAFORSEO_LOGIN": "you@example.com",
  "DATAFORSEO_PASSWORD": "your-api-password",
  "DATAFORSEO_LOCATION": "2840",
  "DATAFORSEO_LANGUAGE": "en"
}
```

---

## Full settings.json example

```json
{
  "mcpServers": {
    "dataforseo": {
      "command": "node",
      "args": ["/Users/yourname/mcp-dataforseo/index.mjs"],
      "env": {
        "DATAFORSEO_LOGIN": "you@example.com",
        "DATAFORSEO_PASSWORD": "your-api-password",
        "DATAFORSEO_LOCATION": "1009756",
        "DATAFORSEO_LANGUAGE": "ja"
      }
    }
  }
}
```

---

## Requirements

- **Node.js 18+** (uses native `fetch`)
- A [DataForSEO](https://dataforseo.com) account with API access

---

## How it works

The server speaks the [MCP stdio transport](https://spec.modelcontextprotocol.io/specification/basic/transports/) — Claude Code launches it as a subprocess and communicates over stdin/stdout. No HTTP server, no ports, no external npm packages required.
