const http = require('http');
const fs = require('fs');
const path = require('path');

const port = Number(process.env.MYRAX_PLUGIN_PORT || 0);
const dataDir = process.env.MYRAX_PLUGIN_DATA || path.join(__dirname, '.data');
const configPath = path.join(dataDir, 'session.json');

function ensureDataDir() {
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o750 });
}

function readSession() {
  try {
    return JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch {
    return {};
  }
}

function writeSession(next) {
  ensureDataDir();
  fs.writeFileSync(configPath, JSON.stringify(next, null, 2), { mode: 0o600 });
}

function clearSession() {
  try {
    fs.unlinkSync(configPath);
  } catch {
  }
}

function normalizeBaseUrl(value) {
  const text = String(value || '').trim().replace(/\/+$/, '');
  if (!text) throw new Error('Marzban URL is required');
  const url = new URL(text);
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Marzban URL must start with http:// or https://');
  }
  return url.toString().replace(/\/+$/, '');
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function sendJSON(res, status, payload) {
  const body = Buffer.from(JSON.stringify(payload));
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': body.length
  });
  res.end(body);
}

function sendError(res, status, message, detail) {
  sendJSON(res, status, { error: message, detail });
}

async function marzbanFetch(session, apiPath, options = {}) {
  if (!session.baseUrl || !session.token) {
    const error = new Error('Marzban is not connected');
    error.status = 401;
    throw error;
  }
  const target = `${session.baseUrl}/api${apiPath}`;
  const headers = new Headers(options.headers || {});
  headers.set('authorization', `Bearer ${session.token}`);
  if (!headers.has('accept')) headers.set('accept', 'application/json');
  return fetch(target, { ...options, headers });
}

async function connect(req, res) {
  const raw = await readBody(req);
  const payload = raw.length ? JSON.parse(raw.toString('utf8')) : {};
  const baseUrl = normalizeBaseUrl(payload.baseUrl);
  const username = String(payload.username || '').trim();
  const password = String(payload.password || '');

  if (!username || !password) {
    sendError(res, 400, 'Username and password are required');
    return;
  }

  const form = new URLSearchParams();
  form.set('username', username);
  form.set('password', password);

  const tokenResponse = await fetch(`${baseUrl}/api/admin/token`, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/x-www-form-urlencoded'
    },
    body: form
  });

  const tokenPayload = await safePayload(tokenResponse);
  if (!tokenResponse.ok) {
    sendError(res, tokenResponse.status, tokenPayload.detail || tokenPayload.error || 'Login failed', tokenPayload);
    return;
  }

  const session = {
    baseUrl,
    token: tokenPayload.access_token,
    tokenType: tokenPayload.token_type || 'bearer',
    connectedAt: new Date().toISOString()
  };

  const adminResponse = await marzbanFetch(session, '/admin');
  const admin = await safePayload(adminResponse);
  if (!adminResponse.ok) {
    sendError(res, adminResponse.status, admin.detail || 'Could not load admin profile', admin);
    return;
  }

  session.admin = admin;
  writeSession(session);
  sendJSON(res, 200, publicSession(session));
}

function publicSession(session) {
  return {
    configured: Boolean(session.baseUrl && session.token),
    baseUrl: session.baseUrl || '',
    admin: session.admin || null,
    connectedAt: session.connectedAt || null
  };
}

async function safePayload(response) {
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return response.json().catch(() => ({}));
  }
  const text = await response.text().catch(() => '');
  try {
    return JSON.parse(text);
  } catch {
    return { detail: text };
  }
}

async function proxy(req, res, session) {
  const incoming = new URL(req.url, 'http://plugin.local');
  const apiPath = incoming.pathname.replace(/^\/api/, '') + incoming.search;
  const body = ['GET', 'HEAD'].includes(req.method) ? undefined : await readBody(req);
  const headers = {};
  for (const [key, value] of Object.entries(req.headers)) {
    if (['host', 'connection', 'content-length', 'accept-encoding'].includes(key.toLowerCase())) continue;
    headers[key] = value;
  }

  const response = await marzbanFetch(session, apiPath || '/', {
    method: req.method,
    headers,
    body
  });

  const responseHeaders = {};
  response.headers.forEach((value, key) => {
    if (['content-encoding', 'transfer-encoding', 'connection'].includes(key.toLowerCase())) return;
    responseHeaders[key] = value;
  });
  res.writeHead(response.status, responseHeaders);
  const buffer = Buffer.from(await response.arrayBuffer());
  res.end(buffer);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://plugin.local');
    const session = readSession();

    if (req.method === 'GET' && url.pathname === '/health') {
      sendJSON(res, 200, { ok: true, plugin: process.env.MYRAX_PLUGIN_ID || 'marzban' });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/state') {
      if (session.baseUrl && session.token) {
        try {
          const adminResponse = await marzbanFetch(session, '/admin');
          if (adminResponse.ok) {
            session.admin = await safePayload(adminResponse);
            writeSession(session);
          }
        } catch {
        }
      }
      sendJSON(res, 200, publicSession(session));
      return;
    }

    if (req.method === 'POST' && url.pathname === '/connect') {
      await connect(req, res);
      return;
    }

    if (req.method === 'POST' && url.pathname === '/disconnect') {
      clearSession();
      sendJSON(res, 200, { configured: false });
      return;
    }

    if (url.pathname.startsWith('/api/')) {
      await proxy(req, res, session);
      return;
    }

    sendError(res, 404, 'Not found');
  } catch (error) {
    sendError(res, error.status || 500, error.message || 'Runtime error');
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Marzban plugin runtime listening on 127.0.0.1:${port}`);
});
