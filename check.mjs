// Checks the built website: page addresses, internal links, images and structured data.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const DIST = path.join(import.meta.dirname, 'dist');
const { url } = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'content/site.json')));
const errors = [];
const exists = (p) => fs.existsSync(path.join(DIST, decodeURI(p.endsWith('/') ? `${p}index.html` : p)));

// Addresses that Google and customers already know. They must never disappear.
for (const p of fs.readFileSync(path.join(import.meta.dirname, 'content/known-urls.txt'), 'utf8').trim().split('\n')) {
  if (!exists(p)) errors.push(`Known address is gone: ${p}`);
}
const headers = fs.readFileSync(path.join(DIST, '_headers'), 'utf8');
const files = fs.readdirSync(DIST, { recursive: true }).filter((f) => f.endsWith('.html'));
for (const f of files) {
  const html = fs.readFileSync(path.join(DIST, f), 'utf8');
  const refs = [...html.matchAll(/(?:href|src|content)="([^"]+)"/g)].map((m) => m[1]).concat([...html.matchAll(/srcset="([^"]+)"/g)].flatMap((m) => m[1].split(',').map((s) => s.trim().split(' ')[0])));
  for (const r of refs) {
    const local = r.startsWith(`${url}/`) ? r.slice(url.length) : r;
    if (local.startsWith('/') && !exists(local.split(/[?#]/)[0])) errors.push(`${f}: broken link ${r}`);
    if (r.startsWith("#") && !/^#[0-9a-f]{6}$/i.test(r) && !html.includes(`id="${r.slice(1)}"`)) errors.push(`${f}: missing section ${r}`);
  }
  for (const m of html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)) {
    try { JSON.parse(m[1]); } catch { errors.push(`${f}: invalid structured data`); }
  }
  for (const m of html.matchAll(/<script>(.*?)<\/script>/gs)) {
    if (!headers.includes(createHash('sha256').update(m[1]).digest('base64'))) errors.push(`${f}: inline script is blocked by the security policy in public/_headers`);
  }
  if (html.includes('{{')) errors.push(`${f}: unfilled placeholder`);
}
// Cloudflare refuses to publish with more than 100 rules from the first one with * on
const rules = fs.readFileSync(path.join(DIST, '_redirects'), 'utf8').trim().split('\n');
const star = rules.findIndex((x) => x.includes('*'));
if (star >= 0 && rules.length - star > 100) errors.push('_redirects: too many rules after the first one with *');
if (errors.length) {
  console.error([...new Set(errors)].join('\n'));
  process.exit(1);
}
console.log(`Checked ${files.length} pages: everything is fine`);
