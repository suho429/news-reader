import express from 'express';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getApiKey, getHealthPayload, handleNewsQuery } from '../lib/newsService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load server/.env first; fall back to root .env if NEWSAPI_KEY is still unset.
dotenv.config({ path: path.join(__dirname, '.env') });
if (!process.env.NEWSAPI_KEY) {
  dotenv.config({ path: path.join(__dirname, '..', '.env') });
}

const PORT = Number(process.env.PORT) || 5177;
const app = express();

app.get('/api/health', (_req, res) => {
  res.json(getHealthPayload());
});

app.get('/api/news', async (req, res) => {
  const result = await handleNewsQuery(req.query);
  return res.status(result.status).json(result.body);
});

app.use('/api/*', (_req, res) => {
  res.status(404).json({
    status: 'error',
    code: 'notFound',
    message: 'API endpoint not found.',
  });
});

app.listen(PORT, () => {
  console.log(`[news-reader-proxy] Listening on http://localhost:${PORT} (apiKeyConfigured=${Boolean(getApiKey())})`);
});
