import { createHmac } from 'node:crypto';

const secret = process.env.WEBHOOK_SECRET;
const token = process.env.GITHUB_TOKEN;
const repo = process.env.TARGET_REPO;
const pr = Number(process.argv[2]);

if (!secret || !repo || !pr) {
  console.error('usage: node --env-file=.env tools/send-webhook.mjs <pr-number>');
  process.exit(1);
}

const res = await fetch(`https://api.github.com/repos/${repo}/pulls/${pr}`, {
  headers: token ? { Authorization: `Bearer ${token}` } : {},
});

if (!res.ok) {
  console.error(`GitHub ${res.status}: ${await res.text()}`);
  process.exit(1);
}

const p = await res.json();

const payload = {
  action: 'synchronize',
  repository: { full_name: repo },
  pull_request: { number: pr, base: { sha: p.base.sha }, head: { sha: p.head.sha } },
};

const body = JSON.stringify(payload);
const sig = 'sha256=' + createHmac('sha256', secret).update(body).digest('hex');

const out = await fetch('http://localhost:3000/webhook/github', {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    'x-github-event': 'pull_request',
    'x-hub-signature-256': sig,
  },
  body,
});

console.log(out.status, await out.text());
console.log(`base ${p.base.sha.slice(0, 7)} → head ${p.head.sha.slice(0, 7)}`);
