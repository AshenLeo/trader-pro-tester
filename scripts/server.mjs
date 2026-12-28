import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST_FILE = path.join(ROOT, 'dist', 'trader_pro_tester.html');
const PORT = Number(process.env.PORT) || 4173;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

function setCommonHeaders(res, contentType, length) {
  res.setHeader('Content-Type', contentType);
  if (Number.isFinite(length)) res.setHeader('Content-Length', String(length));
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Content-Security-Policy', 'frame-ancestors *');
  // Explicitly omit X-Frame-Options, COOP, COEP, and Content-Encoding (plain UTF-8)
}

function sendFile(res, method, filePath, contentType) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.statusCode = 404;
      setCommonHeaders(res, 'text/plain; charset=utf-8', 9);
      res.end(method === 'HEAD' ? undefined : 'Not found');
      return;
    }
    res.statusCode = 200;
    setCommonHeaders(res, contentType, data.length);
    res.end(method === 'HEAD' ? undefined : data);
  });
}

const server = http.createServer((req, res) => {
  const method = (req.method || 'GET').toUpperCase();
  const ts = new Date().toISOString();
  console.log(`[${ts}] ${method} ${req.url} | host=${req.headers.host || '-'} | remote=${req.socket.remoteAddress || '-'} | enc=${req.headers['accept-encoding'] || '-'} | ua=${(req.headers['user-agent'] || '-').slice(0, 60)}`);

  if (method === 'OPTIONS') {
    res.statusCode = 204;
    setCommonHeaders(res, 'text/plain; charset=utf-8', 0);
    res.end();
    return;
  }

  let urlPath = '/';
  try {
    urlPath = decodeURIComponent(new URL(req.url || '/', 'http://localhost').pathname);
  } catch {
    urlPath = '/';
  }

  if (urlPath === '/favicon.ico') {
    res.statusCode = 204;
    setCommonHeaders(res, 'image/x-icon', 0);
    res.end();
    return;
  }

  if (urlPath === '/healthz') {
    const body = Buffer.from('ok');
    res.statusCode = 200;
    setCommonHeaders(res, 'text/plain; charset=utf-8', body.length);
    res.end(method === 'HEAD' ? undefined : body);
    return;
  }

  if (urlPath === '/probe') {
    const body = Buffer.from('<!DOCTYPE html><html><body style="background:#0a0a0c;color:#f5d67b;font-family:sans-serif;padding:24px"><h1>Trader Pro Tester Proxy Probe OK</h1><p>Static uncompressed HTML (zero JS) reached your side panel on port ' + PORT + '.</p></body></html>');
    res.statusCode = 200;
    setCommonHeaders(res, 'text/html; charset=utf-8', body.length);
    res.end(method === 'HEAD' ? undefined : body);
    return;
  }

  // Serve the self-contained single-file bundle atomically on root / index / SPA routes
  if (urlPath === '/' || urlPath === '/index.html' || urlPath === '/trader_pro_tester.html') {
    if (fs.existsSync(DIST_FILE)) {
      sendFile(res, method, DIST_FILE, 'text/html; charset=utf-8');
      return;
    }
    sendFile(res, method, path.join(ROOT, 'index.html'), 'text/html; charset=utf-8');
    return;
  }

  // Prevent directory traversal when serving modular assets
  const safePath = path.normalize(path.join(ROOT, urlPath));
  if (safePath.startsWith(ROOT) && fs.existsSync(safePath) && fs.statSync(safePath).isFile()) {
    const ext = path.extname(safePath).toLowerCase();
    sendFile(res, method, safePath, MIME[ext] || 'application/octet-stream');
    return;
  }

  // Unknown non-extension path -> serve bundled app
  if (!path.extname(urlPath) && fs.existsSync(DIST_FILE)) {
    sendFile(res, method, DIST_FILE, 'text/html; charset=utf-8');
    return;
  }

  res.statusCode = 404;
  setCommonHeaders(res, 'text/plain; charset=utf-8', 9);
  res.end(method === 'HEAD' ? undefined : 'Not found');
});

// Dual-stack bind: accepts both IPv4 (127.0.0.1 / 0.0.0.0) and IPv6 (::1)
server.listen({ port: PORT, host: '::', ipv6Only: false }, () => {
  console.log(`Trader Pro Tester HTTP/1.1 dual-stack server listening on http://localhost:${PORT} (IPv4 + IPv6)`);
  console.log(`Serving self-contained bundle: ${DIST_FILE}`);
});

server.on('error', err => {
  if (err && (err.code === 'EAFNOSUPPORT' || err.code === 'EINVAL')) {
    server.listen({ port: PORT, host: '0.0.0.0' }, () => {
      console.log(`Trader Pro Tester HTTP/1.1 server listening on http://0.0.0.0:${PORT} (IPv4)`);
    });
  } else {
    console.error('Server error:', err);
    process.exit(1);
  }
});
