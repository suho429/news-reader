import { handleNewsQuery } from '../lib/newsService.js';

function extractQuery(req) {
  if (req.query && typeof req.query === 'object') {
    return req.query;
  }
  const url = new URL(req.url || '/', 'http://localhost');
  return Object.fromEntries(url.searchParams.entries());
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({
      status: 'error',
      code: 'methodNotAllowed',
      message: 'Method not allowed. Use GET.',
    });
  }

  const result = await handleNewsQuery(extractQuery(req));

  if (result.status === 200) {
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  } else {
    res.setHeader('Cache-Control', 'no-store');
  }

  return res.status(result.status).json(result.body);
}
