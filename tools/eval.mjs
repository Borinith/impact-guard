import { readdir, readFile } from 'node:fs/promises';

const API = 'http://localhost:3000';
const post = async (p) => (await fetch(API + p, { method: 'POST' })).json();
const get = async (p) => (await fetch(API + p)).json();

const files = await readdir('eval/cases');
const cases = await Promise.all(
  files.filter((f) => f.endsWith('.json'))
    .map(async (f) => JSON.parse(await readFile(`eval/cases/${f}`, 'utf8'))),
);

let tp = 0, fp = 0, fn = 0, noOpOk = 0, noOpTotal = 0;
const rows = [];

for (const c of cases) {
  const base = await post(`/index/run?ref=${c.base}`);
  const head = await post(`/index/run?ref=${c.head}`);
  const a = await get(`/analyze?from=${base.runId}&to=${head.runId}`);
  const pred = new Set(a.affected.filter((n) => n.depth > 0).map((n) => `${n.kind}:${n.key}`));
  const exp = new Set(c.expected);

  const hit = [...pred].filter((k) => exp.has(k)).length;
  const extra = [...pred].filter((k) => !exp.has(k));
  const missed = [...exp].filter((k) => !pred.has(k));

  if (exp.size === 0) {
    noOpTotal++;
    
    if (pred.size === 0) {
        noOpOk++;
    }
  }

  tp += hit; 
  fp += extra.length;
  fn += missed.length;

  rows.push(`| ${c.id} | ${hit} | ${extra.length} | ${missed.length} | ${missed.join(', ') || '—'} |`);
  
  if (extra.length) {
    console.log(`FP in ${c.id}:`, extra);
  }
}

const precision = tp + fp ? tp / (tp + fp) : 1;
const recall = tp + fn ? tp / (tp + fn) : 1;
const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;

console.log(['| case | TP | FP | FN | missed |', '|---|---|---|---|---|', ...rows].join('\n'));
console.log(`\nmicro precision ${precision.toFixed(3)}  recall ${recall.toFixed(3)}  F1 ${f1.toFixed(3)}`);
console.log(`correct no-ops: ${noOpOk}/${noOpTotal}`);
