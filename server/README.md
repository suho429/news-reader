# News Reader Proxy Server

Lightweight Node.js + Express proxy that keeps your `NEWSAPI_KEY` secret on the server while forwarding requests to [NewsAPI.org](https://newsapi.org/).

## Setup

1. Install dependencies (from the repo root or inside `server/`):
   ```bash
   npm run server:install
   ```
2. Create `server/.env` from `server/.env.example`:
   ```bash
   cp server/.env.example server/.env
   ```
3. Set your API key in `server/.env`:
   ```env
   NEWSAPI_KEY=your_actual_newsapi_key
   PORT=5177
   ```
   (If `server/.env` does not define `NEWSAPI_KEY`, the server also checks a root `.env` file as a fallback.)

## Routes

### `GET /api/health`
Returns server status and whether `NEWSAPI_KEY` is configured (never exposes the key itself).

### `GET /api/news`
Proxies to NewsAPI.org v2 using the `X-Api-Key` HTTP header:

- **Search mode** (when `q` is non-empty):
  - Calls `GET https://newsapi.org/v2/everything?q=<q>&language=en&sortBy=publishedAt&pageSize=<pageSize>&page=<page>`
  - Ignores `category`.
- **Category mode** (when `q` is empty):
  - Calls `GET https://newsapi.org/v2/top-headlines?country=us&category=<category>&pageSize=<pageSize>&page=<page>`
  - Supported categories: `technology` (default), `general`, `science`, `sports`, `business`, `health`, `entertainment`.

Removed placeholder articles (`title === "[Removed]"`) and entries without a `url` are filtered out before returning JSON to the client.

## Security Notes

- The API key is sent strictly via the `X-Api-Key` HTTP header and never included in URLs, responses, or server logs.
- Never commit `.env` files to version control.

## Vercel Deployment

When deployed to Vercel, `/api/health` and `/api/news` are served by Vercel Serverless Functions (`api/health.js`, `api/news.js`) sharing the same logic in `lib/newsService.js`. Set `NEWSAPI_KEY` in **Vercel Project Settings → Environment Variables**.
