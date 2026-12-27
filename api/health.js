import { getHealthPayload } from '../lib/newsService.js';

export default function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({
      status: 'error',
      code: 'methodNotAllowed',
      message: 'Method not allowed. Use GET.',
    });
  }

  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json(getHealthPayload());
}
