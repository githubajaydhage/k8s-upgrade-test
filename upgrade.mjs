#!/usr/bin/env node
// Tries a Kubernetes upgrade on a copy: two small clusters, the version you run and the one you want, both with your manifests.
// Usage: node upgrade.mjs --from 1.33 --to 1.35 [--out report.json] file.yaml directory ...
import { execFileSync, spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const LEVELS = { stop: 'Breaks with the upgrade', drain: 'Blocks the upgrade', soon: 'Breaks with a later version' };

export function documents(text) { return text.split(/^---.*$/m).map(d => d.trim()).filter(d => d.replace(/^\s*#.*$/gm, '').trim()); }
export const nameOf = o => `${o.kind || 'Object'} ${[o.metadata?.namespace, o.metadata?.name].filter(Boolean).join('/')}`;

// What the API server says about an object, in words. null when it is fine.
export function verdict(kind, answer) {
  if (answer.ok) return null;
  const gone = answer.text.match(/no matches for kind "(\w+)" in version "([^"]+)"/);
  if (gone) return { level: 'stop', what: `${kind}: ${gone[2]} is gone`, why: `The new version does not know ${gone[1]} in ${gone[2]} any more. Applying it fails, and so does every deployment that contains it.` };
  const field = answer.text.match(/unknown field "([^"]+)"/);
  if (field) return { level: 'stop', what: `${kind}: ${field[1]} is gone`, why: 'The new version removed this field. Strict tools refuse the object, others drop the setting without a word.' };
  return { level: 'stop', what: `${kind}: refused`, why: answer.text.replace(/^(error|Error from server[^:]*): /, '').replace(/\s+/g, ' ').slice(0, 300) };
}
// Warnings such as: Warning: policy/v1beta1 PodDisruptionBudget is deprecated in v1.21+, unavailable in v1.25+; use policy/v1 PodDisruptionBudget
export function warnings(kind, text) {
  return [...text.matchAll(/^Warning: (.+)$/gm)].map(m => m[1]).filter(w => /deprecated|unavailable|removed|non-functional/.test(w)).map(w => ({ level: 'soon', what: `${kind}: ${w.split(/ is | in v/)[0]} is on its way out`, why: w.replace(/;/, ':') + '.' }));
}
// Whether machines can be emptied one by one, which every upgrade has to do
export function drains(budgets) {
  return budgets.filter(b => b.status?.expectedPods > 0 && b.status.disruptionsAllowed === 0).map(b => ({ level: 'drain', what: `${nameOf({ ...b, kind: 'PodDisruptionBudget' })}: no pod may stop`, why: `${b.status.currentHealthy} of ${b.status.expectedPods} pods run and ${b.status.desiredHealthy} have to. So no machine can be emptied, and the upgrade waits until somebody steps in. Run one more copy, or allow one to be missing.` }));
}

function main(args) {
  const option = (name, normal) => { const i = args.indexOf('--' + name); return i < 0 ? normal : args.splice(i, 2)[1]; };
  const from = option('from'), to = option('to'), out = option('out'), keep = args.includes('--keep'); args = args.filter(a => a !== '--keep');
  if (!from || !to || !args.length) { console.error('Usage: upgrade.mjs --from 1.33 --to 1.35 [--out report.json] file.yaml directory ...'); process.exit(2); }
  const files = args.flatMap(function all(f) { return statSync(f).isDirectory() ? readdirSync(f).sort().flatMap(x => all(join(f, x))) : /\.(ya?ml|json)$/.test(f) ? [f] : []; });
  const run = (cmd, a, input) => { const r = spawnSync(cmd, a, { input, encoding: 'utf8', maxBuffer: 1e9 }); return { ok: r.status === 0, text: (r.stderr || r.error?.message || '').trim(), out: r.stdout || '' }; };
  const cluster = version => ({ name: 'upgrade-' + version.replaceAll('.', '-'), version });
  const k = (c, a, input) => run('kubectl', ['--context', 'kind-' + c.name, ...a], input);
  const old = cluster(from), next = cluster(to), start = Date.now(), log = (...x) => console.error(...x);
  try {
    for (const c of [old, next]) {
      log(`Starting Kubernetes ${c.version}`);
      const image = 'kindest/node:' + newest(c.version), made = run('kind', ['create', 'cluster', '-q', '--name', c.name, '--image', image, '--wait', '120s']);
      if (!made.ok) throw new Error(`No cluster with ${image}: ${made.text.slice(-400)}`);
      c.is = JSON.parse(k(c, ['version', '-o', 'json']).out).serverVersion.gitVersion;
    }
    const objects = files.flatMap(f => documents(readFileSync(f, 'utf8')).map(text => {
      const r = run('kubectl', ['create', '--dry-run=client', '--validate=false', '-o', 'json', '-f', '-', '--context', 'kind-' + old.name], text);
      let o = {}; try { o = JSON.parse(r.out); } catch { o = { kind: text.match(/^kind:\s*(\S+)/m)?.[1], metadata: { name: text.match(/^\s+name:\s*(\S+)/m)?.[1] } }; }
      return { text, file: f, label: nameOf(o), kind: o.kind };
    }));
    const order = ['Namespace', 'CustomResourceDefinition'], rank = o => { const i = order.indexOf(o.kind); return i < 0 ? order.length : i; };
    objects.sort((a, b) => rank(a) - rank(b));
    const found = [], put = (c, o) => k(c, ['apply', '--server-side', '--force-conflicts', '--validate=strict', '-f', '-'], o.text);
    let already = 0;
    for (const o of objects) {
      const before = put(old, o), after = put(next, o), add = x => found.push({ ...x, file: o.file }); // the same object, on both versions
      if (!before.ok) { already++; add({ level: 'stop', what: `${o.label}: refused already today`, why: before.text.replace(/\s+/g, ' ').slice(0, 300) }); }
      else if (after.ok) warnings(o.label, after.text).forEach(add);
      else add(verdict(o.label, after));
    }
    const pause = s => spawnSync('sleep', [String(s)]);
    log('Waiting for the pods'); pause(5); for (let i = 0; i < 30; i++) { const p = JSON.parse(k(old, ['get', 'pods', '-A', '-o', 'json']).out).items; if (p.every(x => x.status.phase === 'Succeeded' || x.status.conditions?.some(c => c.type === 'Ready' && c.status === 'True'))) break; pause(2); }
    pause(3); // the budgets are counted a moment later
    for (const x of drains(JSON.parse(k(old, ['get', 'pdb', '-A', '-o', 'json']).out).items)) found.push(x);
    const report = { from: old.is, to: next.is, objects: objects.length, tried: objects.map(o => o.label), already, seconds: Math.round((Date.now() - start) / 1000), found, date: new Date().toISOString().slice(0, 10) };
    if (out) writeFileSync(out, JSON.stringify(report, null, 1) + '\n');
    for (const [level, title] of Object.entries(LEVELS)) { const list = found.filter(f => f.level === level); if (list.length) { console.log(`\n${title}`); for (const f of list) console.log(`  ${f.what}${f.file ? ` (${f.file})` : ''}\n    ${f.why}`); } }
    const bad = found.filter(f => f.level !== 'soon').length;
    console.log(`\n${old.is} to ${next.is}: ${objects.length} objects tried, ${bad ? `${bad} to fix first` : 'ready for the upgrade'}.`);
    return bad ? 1 : 0;
  } finally { if (!keep) for (const c of [old, next]) run('kind', ['delete', 'cluster', '-q', '--name', c.name]); }
}
// kind publishes one image for each patch version. Ask Docker Hub for the newest one of 1.35.
function newest(version) {
  if (/^v?\d+\.\d+\.\d+/.test(version)) return 'v' + version.replace(/^v/, '');
  const url = `https://hub.docker.com/v2/repositories/kindest/node/tags?page_size=100&name=v${version}.`;
  const tags = JSON.parse(execFileSync('curl', ['-sfL', '--retry', '3', url], { encoding: 'utf8' })).results.map(t => t.name).filter(t => /^v\d+\.\d+\.\d+$/.test(t) && t.startsWith(`v${version}.`));
  if (!tags.length) throw new Error(`kind has no image for Kubernetes ${version}`);
  return tags.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1);
}
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) // npx starts it through a link
  process.exit(main(process.argv.slice(2)));
