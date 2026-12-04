#!/usr/bin/env node
import fs from 'node:fs';

const files = {
  '/index.html': ['text/html; charset=utf-8', fs.readFileSync('index.html', 'utf8')],
  '/calc.js': ['application/javascript; charset=utf-8', fs.readFileSync('calc.js', 'utf8')],
  '/app.v1.3.js': ['application/javascript; charset=utf-8', fs.readFileSync('app.v1.3.js', 'utf8')],
};

const worker = `const F = ${JSON.stringify(files)};
export default {
  async fetch(req) {
    const u = new URL(req.url);
    let p = u.pathname;
    if (p === '/' || p === '') p = '/index.html';
    const f = F[p];
    if (!f) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store, max-age=0, must-revalidate' } });
    return new Response(f[1], {
      headers: {
        'content-type': f[0],
        'cache-control': 'no-store, max-age=0, must-revalidate',
        'pragma': 'no-cache',
        'x-content-type-options': 'nosniff',
      },
    });
  },
};
`;

fs.writeFileSync('worker.js', worker);
console.log('wrote worker.js', worker.length, 'bytes');
