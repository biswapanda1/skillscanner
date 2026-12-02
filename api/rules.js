/**
 * Vercel serverless function: GET /api/rules
 * Returns the detection rule catalog and category labels.
 */
import { catalog, CATEGORY_LABELS } from '../src/rules/index.js';

export default function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.end(JSON.stringify({ categories: CATEGORY_LABELS, rules: catalog }));
}
