/**
 * Vercel serverless function: POST /api/scan
 * Accepts { files: [{ name, content }] } and returns a scan report.
 */
import { scanFiles } from '../src/scanner.js';

const MAX_FILES = 200;
const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB per file
const MAX_BODY_BYTES = 12 * 1024 * 1024; // 12 MB total

function sendJson(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(obj));
}

async function readJson(req) {
  // Vercel's Node runtime may pre-parse the body; handle both cases.
  if (req.body != null) {
    if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
    if (Buffer.isBuffer(req.body)) return JSON.parse(req.body.toString('utf8') || '{}');
    return req.body;
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new Error('Payload too large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  try {
    const payload = await readJson(req);
    const files = Array.isArray(payload.files) ? payload.files : [];
    if (!files.length) return sendJson(res, 400, { error: 'No files provided' });
    if (files.length > MAX_FILES) {
      return sendJson(res, 400, { error: `Too many files (max ${MAX_FILES})` });
    }

    const cleaned = files
      .filter((f) => f && typeof f.content === 'string')
      .map((f) => ({
        name: String(f.name || 'untitled'),
        content: f.content.slice(0, MAX_FILE_BYTES),
      }));

    if (!cleaned.length) return sendJson(res, 400, { error: 'No valid file content' });

    const report = scanFiles(cleaned, { source: 'upload' });
    return sendJson(res, 200, report);
  } catch (err) {
    const message = err?.message || 'Bad request';
    return sendJson(res, message === 'Payload too large' ? 413 : 400, { error: message });
  }
}
