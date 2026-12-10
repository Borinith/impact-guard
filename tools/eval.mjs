import { readdir, readFile } from 'node:fs/promises';

const API = process.env.EVAL_API ?? 'http://localhost:3000';

async function call(path, method = 'GET') {
  const res = await fetch(API + path, { method });

  if (!res.ok) {
    throw new Error(`${method} ${path} -> ${res.status} ${await res.text()}`);
  }

  return res.json();
}

const files = (await readdir('eval/cases')).filter((f) => f.endsWith('.json')).sort();
const cases = await Promise.all(
  files.map(async (f) => JSON.parse(await readFile(`eval/cases/${f}`, 'utf8')))
);

const acc = {
  in: { tp: 0, fp: 0, fn: 0 },
  blind: { tp: 0, fp: 0, fn: 0 }
};

let noOpOk = 0, noOpTotal = 0;
const rows = [];
const failures = [];

for (const c of cases) {
  try {
    const depth = c.depth ?? 6;
    const base = await call(`/index/run?ref=${c.base}`, 'POST');
    const head = await call(`/index/run?ref=${c.head}`, 'POST');
    const a = await call(`/analyze?from=${base.runId}&to=${head.runId}&depth=${depth}`);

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

    const bucket = acc[c.scope ?? 'in'];
    bucket.tp += hit;
    bucket.fp += extra.length;
    bucket.fn += missed.length;

    rows.push(`| ${c.id} | ${c.scope ?? 'in'} | ${hit} | ${extra.length} | ${missed.length} | ${missed.join(', ') || '-'} |`);

    if (extra.length) {
      console.log(`FP in ${c.id}:`, extra);
    }
  } catch (e) {
    failures.push(`${c.id}: ${e.message}`);
    rows.push(`| ${c.id} | ${c.scope ?? 'in'} | ERROR | - | - | - |`);
  }
}

const metrics = (b) => {
  if (b.tp + b.fp + b.fn === 0) {
    return null;
  }

  const p = b.tp + b.fp ? b.tp / (b.tp + b.fp) : 1;
  const r = b.tp + b.fn ? b.tp / (b.tp + b.fn) : 1;

  return {
    p,
    r,
    f1: p + r ? (2 * p * r) / (p + r) : 0
  };
};

const all = {
  tp: acc.in.tp + acc.blind.tp,
  fp: acc.in.fp + acc.blind.fp,
  fn: acc.in.fn + acc.blind.fn
};

console.log(['| case | scope | TP | FP | FN | missed |', '|---|---|---|---|---|---|', ...rows].join('\n'));
console.log('');

for (const [name, b] of [['in-scope', acc.in], ['blind', acc.blind], ['combined', all]]) {
  const m = metrics(b);

  const line = m
    ? `precision ${m.p.toFixed(3)}  recall ${m.r.toFixed(3)}  F1 ${m.f1.toFixed(3)}`
    : 'no observations';

  console.log(`${name.padEnd(10)} ${line}  (TP ${b.tp} FP ${b.fp} FN ${b.fn})`);
}

console.log(`correct no-ops: ${noOpOk}/${noOpTotal}`);

if (failures.length) {
  console.log('\nFAILURES:');

  for (const f of failures) {
    console.log('  ' + f);
  }

  process.exitCode = 1;
}
