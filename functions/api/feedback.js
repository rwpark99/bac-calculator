const MAX_LEN = 1000;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_IN_WINDOW = 3;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

function safeEqual(a, b) {
  const left = String(a || '');
  const right = String(b || '');
  const max = Math.max(left.length, right.length);
  let diff = left.length ^ right.length;
  for (let i = 0; i < max; i++) {
    diff |= (left.charCodeAt(i) || 0) ^ (right.charCodeAt(i) || 0);
  }
  return diff === 0;
}

function isAuthorized(request, env) {
  const header = request.headers.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  const offered = match ? match[1].trim() : '';
  const expected = env.FEEDBACK_READ_TOKEN || '';
  if (!expected) return false;
  return safeEqual(offered, expected);
}

async function hashIp(ip, pepper) {
  const data = new TextEncoder().encode(`${pepper}|${ip || 'unknown'}`);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function postFeedback(request, env) {
  let data;
  try {
    data = await request.json();
  } catch {
    return json({ ok: false, error: 'invalid' }, 400);
  }
  if (data && (data.website || data.homepage || data.company)) {
    return json({ ok: true });
  }
  const raw = typeof data?.message === 'string' ? data.message : '';
  const text = raw.trim();
  if (!text) return json({ ok: false, error: 'empty' }, 400);
  if (text.length > MAX_LEN) return json({ ok: false, error: 'too_long' }, 400);
  const version = typeof data?.version === 'string' ? data.version.replace(/[^\w.\-]/g, '').slice(0, 16) : '';

  const now = Date.now();
  const ipHash = await hashIp(request.headers.get('CF-Connecting-IP'), env.FEEDBACK_READ_TOKEN || 's');
  await env.DB.prepare('DELETE FROM rate_limit WHERE until < ?').bind(now).run();
  const row = await env.DB.prepare('SELECT n, until FROM rate_limit WHERE h = ?').bind(ipHash).first();
  if (row && Number(row.n) >= MAX_IN_WINDOW && Number(row.until) > now) {
    return json({ ok: false, error: 'slow_down' }, 429);
  }
  if (row && Number(row.until) > now) {
    await env.DB.prepare('UPDATE rate_limit SET n = n + 1 WHERE h = ?').bind(ipHash).run();
  } else {
    await env.DB.prepare('INSERT OR REPLACE INTO rate_limit (h, n, until) VALUES (?, 1, ?)').bind(ipHash, now + WINDOW_MS).run();
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  await env.DB.prepare(
    'INSERT INTO feedback (id, created_at, version, body) VALUES (?, ?, ?, ?)'
  ).bind(id, createdAt, version, text).run();
  return json({ ok: true });
}

async function listFeedback(request, env) {
  if (!isAuthorized(request, env)) return json({ ok: false, error: 'unauthorized' }, 401);
  const url = new URL(request.url);
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 50));
  const { results } = await env.DB.prepare(
    'SELECT id, created_at, version, body FROM feedback ORDER BY created_at DESC LIMIT ?'
  ).bind(limit).all();
  return json({ ok: true, items: results || [] });
}

async function deleteFeedback(request, env) {
  if (!isAuthorized(request, env)) return json({ ok: false, error: 'unauthorized' }, 401);
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!/^[0-9a-f-]{16,40}$/i.test(id)) return json({ ok: false, error: 'invalid' }, 400);
  const res = await env.DB.prepare('DELETE FROM feedback WHERE id = ?').bind(id).run();
  return json({ ok: true, deleted: res.meta?.changes || 0 });
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path !== '/api/feedback') return json({ ok: false, error: 'not_found' }, 404);
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
          'access-control-allow-headers': 'authorization, content-type',
          'cache-control': 'no-store',
        },
      });
    }
    try {
      if (request.method === 'POST') return await postFeedback(request, env);
      if (request.method === 'GET') return await listFeedback(request, env);
      if (request.method === 'DELETE') return await deleteFeedback(request, env);
      return json({ ok: false, error: 'method' }, 405);
    } catch {
      return json({ ok: false, error: 'server' }, 500);
    }
  },
};
