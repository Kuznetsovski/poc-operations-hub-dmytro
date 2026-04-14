/**
 * Strategia 2+1: cap wierszy na użytkownika, potem ~50% losowo w obrębie każdego miesiąca.
 * Uruchomienie: node scripts/reduce-data-csv.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import Papa from 'papaparse';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CSV_PATH = path.join(__dirname, '..', 'public', 'data.csv');

const CAP_PER_USER = 400;
const MONTH_FRACTION = 0.5;
const SEED = 20260402;

function mulberry32(a) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, r) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function monthKey(r) {
  const y = String(r['Year'] ?? '').trim();
  const m = String(r['Month'] ?? '').trim();
  if (y && m) return `${y}-${m.padStart(2, '0')}`;
  const d = String(r['Entry Date'] ?? '').trim();
  const m2 = d.match(/^(\d{4})-(\d{2})/);
  return m2 ? `${m2[1]}-${m2[2]}` : 'unknown';
}

const rand = mulberry32(SEED);
const raw = fs.readFileSync(CSV_PATH, 'utf8');
const parsed = Papa.parse(raw, { header: true, skipEmptyLines: true });
const rows = parsed.data;
const before = rows.length;

const byUser = new Map();
for (const r of rows) {
  const u = String(r['User Name'] ?? '').trim();
  if (!byUser.has(u)) byUser.set(u, []);
  byUser.get(u).push(r);
}

const capped = [];
for (const [, list] of byUser) {
  if (list.length <= CAP_PER_USER) {
    capped.push(...list);
  } else {
    capped.push(...shuffle(list, rand).slice(0, CAP_PER_USER));
  }
}

const byMonth = new Map();
for (const r of capped) {
  const k = monthKey(r);
  if (!byMonth.has(k)) byMonth.set(k, []);
  byMonth.get(k).push(r);
}

const final = [];
for (const [, list] of byMonth) {
  if (list.length === 0) continue;
  const nKeep = Math.max(1, Math.round(list.length * MONTH_FRACTION));
  final.push(...shuffle(list, rand).slice(0, nKeep));
}

const out = Papa.unparse(
  { fields: parsed.meta.fields, data: final },
  { quotes: true, quoteChar: '"', escapeChar: '"', newline: '\n' },
);
fs.writeFileSync(CSV_PATH, out, 'utf8');

console.log(
  JSON.stringify(
    {
      file: 'public/data.csv',
      before,
      afterCapPerUser: capped.length,
      capPerUser: CAP_PER_USER,
      months: byMonth.size,
      afterMonthlySample: final.length,
      monthFraction: MONTH_FRACTION,
      seed: SEED,
    },
    null,
    2,
  ),
);
