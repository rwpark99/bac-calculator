#!/usr/bin/env node
import fs from 'node:fs';

function text(path, ct) {
  return [ct, fs.readFileSync(path, 'utf8'), false];
}
function bin(path, ct) {
  return [ct, fs.readFileSync(path).toString('base64'), true];
}

const files = {
  '/index.html': text('index.html', 'text/html; charset=utf-8'),
  '/calc.js': text('calc.js', 'application/javascript; charset=utf-8'),
  '/app.v1.4.js': text('app.v1.4.js', 'application/javascript; charset=utf-8'),
  '/qr.svg': text('qr.svg', 'image/svg+xml; charset=utf-8'),
  '/qr.png': bin('qr.png', 'image/png'),
  '/og.png': bin('og.png', 'image/png'),
};

const worker = `const F = ${JSON.stringify(files)};
export default {
  async fetch(req) {
    const u = new URL(req.url);
    let p = u.pathname;
    if (p === '/' || p === '') p = '/index.html';
    const f = F[p];
    if (!f) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store, max-age=0, must-revalidate' } });
    const [ct, body, isBin] = f;
    let data = body;
    if (isBin) {
      const s = atob(body);
      const b = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
      data = b;
    }
    const image = ct.startsWith('image/');
    const headers = {
      'content-type': ct,
      'cache-control': image ? 'public, max-age=86400' : 'no-store, max-age=0, must-revalidate',
      'x-content-type-options': 'nosniff',
    };
    if (!image) headers['pragma'] = 'no-cache';
    return new Response(data, { headers });
  },
};
`;

fs.writeFileSync('worker.js', worker);
console.log('wrote worker.js', worker.length, 'bytes');
