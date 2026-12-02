/**
 * Zero-dependency HTTP server for the SkillScanner web UI + API.
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanFiles } from './src/scanner.js';
import { catalog, CATEGORY_LABELS } from './src/rules/index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(__dirname, 'public');
const PORT = process.env.PORT || 3000;
const MAX_BODY = 12 * 1024 * 1024; // 12 MB
const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB per file

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
};

function sendJson(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const filePath = normalize(join(PUBLIC_DIR, rel));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    return sendJson(res, 403, { error: 'Forbidden' });
  }
  try {
    const data = await readFile(filePath);
    res.writeHead(200, { 'Content-Type': MIME[extname(filePath)] || 'application/octet-stream' });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch {
    sendJson(res, 404, { error: 'Not found' });
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const { pathname } = url;

  try {
    if (req.method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, rules: catalog.length });
    }

    if (req.method === 'GET' && pathname === '/api/rules') {
      return sendJson(res, 200, { categories: CATEGORY_LABELS, rules: catalog });
    }

    if (req.method === 'POST' && pathname === '/api/scan') {
      const raw = await readBody(req);
      let payload;
      try {
        payload = JSON.parse(raw || '{}');
      } catch {
        return sendJson(res, 400, { error: 'Invalid JSON body' });
      }
      const files = Array.isArray(payload.files) ? payload.files : [];
      if (!files.length) return sendJson(res, 400, { error: 'No files provided' });
      if (files.length > 200) return sendJson(res, 400, { error: 'Too many files (max 200)' });

      const cleaned = files
        .filter((f) => f && typeof f.content === 'string')
        .map((f) => ({
          name: String(f.name || 'untitled'),
          content: f.content.slice(0, MAX_FILE_BYTES),
        }));
      if (!cleaned.length) return sendJson(res, 400, { error: 'No valid file content' });

      const report = scanFiles(cleaned, { source: 'upload' });
      return sendJson(res, 200, report);
    }

    if (req.method === 'GET' || req.method === 'HEAD') {
      return serveStatic(req, res, pathname);
    }

    sendJson(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    sendJson(res, 500, { error: err?.message || 'Internal server error' });
  }
});

server.listen(PORT, () => {
  console.log(`\n  SkillScanner running at http://localhost:${PORT}`);
  console.log(`  ${catalog.length} detection rules loaded across ${Object.keys(CATEGORY_LABELS).length} categories\n`);
});
