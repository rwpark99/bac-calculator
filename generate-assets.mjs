#!/usr/bin/env node
// Build-time only: creates qr.svg / qr.png / og.png.
// The qrcode-generator package is not included in the deployed app.
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const SHARE_URL = 'https://bac-calc.rwpark-hwp.workers.dev/';
const require = createRequire(import.meta.url);
let QRCode;
try {
  QRCode = require('qrcode-generator');
} catch {
  QRCode = createRequire('/home/box/tools/hwpview-pwa/package.json')('qrcode-generator');
}

const qr = QRCode(0, 'M');
qr.addData(SHARE_URL);
qr.make();
const n = qr.getModuleCount();
const margin = 4;
fs.writeFileSync('qr.svg', qr.createSvgTag({ scalable: true, margin, cellColor: '#1c1412' }));
const matrix = [];
for (let r = 0; r < n; r++) {
  const row = [];
  for (let c = 0; c < n; c++) row.push(qr.isDark(r, c) ? 1 : 0);
  matrix.push(row);
}
fs.writeFileSync('qr-matrix.json', JSON.stringify({ url: SHARE_URL, margin, matrix }));
const py = spawnSync('python3', ['generate-og.py'], { stdio: 'inherit' });
if (py.status !== 0) process.exit(py.status || 1);
fs.rmSync('qr-matrix.json', { force: true });
console.log('wrote qr.svg, qr.png, og.png');
