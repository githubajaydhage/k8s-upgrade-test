import { choose, scene } from './scene.mjs';
const $ = id => document.getElementById(id), el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids); return n; };
const LEVELS = [['stop', 'Breaks with the upgrade', 'bad'], ['drain', 'Blocks the upgrade', 'warn'], ['soon', 'Breaks with a later version', 'info']];
const RUNS = [['old.json', 'A shop nobody touched for years'], ['today.json', 'The same shop, up to date']], short = v => v.replace(/^v?(\d+\.\d+).*/, '$1');
const reports = await Promise.all(RUNS.map(async ([file, title]) => ({ title, ...await (await fetch(file)).json() })));
const fix = r => r.found.filter(f => f.level !== 'soon').length;
$('title').textContent = `From Kubernetes ${short(reports[0].from)} to ${short(reports[0].to)}: ${fix(reports[0])} problems found on a copy, not in production.`;
$('reports').append(...reports.map(r => el('section', 'plate report', el('h2', '', r.title, el('span', '', `${r.from} to ${r.to}`)),
  el('p', '', `${r.objects} objects tried on both versions in ${r.seconds} seconds. ${fix(r) ? `${fix(r)} to fix first.` : 'Ready for the upgrade.'}`),
  ...LEVELS.flatMap(([level, title, lamp]) => { const list = r.found.filter(f => f.level === level); return list.length ? [el('h3', '', el('span', `lamp ${lamp}`), title), el('ul', 'found', ...list.map(f => el('li', '', el('b', '', f.what), el('p', '', f.why))))] : []; }))));
$('made').textContent = `Run on ${new Date(reports[0].date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} with the files in the folder "example". The reports are made again with every change to the code and every week.`;
// The same run as a picture: every object goes to both versions
let now = reports[0];
const view = scene($('scene'), 'Every object of the shop is sent to two clusters, one with the old version and one with the new one.', (m, narrow) => {
  const names = now.tried || now.found.map(f => f.what.split(':')[0]), h = names.length * 60 + 74; m.size(narrow ? 360 : 860, h);
  const old = narrow ? m.box(208, 6, 70, h - 12, short(now.from)) : m.box(430, 6, 180, h - 12, short(now.from), 'what you run'), next = narrow ? m.box(286, 6, 70, h - 12, short(now.to)) : m.box(664, 6, 180, h - 12, short(now.to), 'what you want');
  return { old, next, list: names.map((name, i) => { const y = 62 + i * 60, [kind, id = ''] = name.split(' '), chip = m.box(4, y, narrow ? 196 : 300, 50, kind, id.replace('default/', '')); return { name, chip, a: m.pod(old.at[0], y + 25, '', 'gone', 30), b: m.pod(next.at[0], y + 25, '', 'gone', 30) }; }) };
});
choose($('runs'), RUNS.map(r => r[1]), i => { now = reports[i]; view.run(async (p, w) => {
  const about = (o, level) => now.found.find(f => f.level === level && f.what.startsWith(o.name + ':')); p.say('Each object goes to both versions, exactly as a deployment would send it.'); await p.wait(900);
  for (const o of w.list) { const stop = about(o, 'stop'), soon = about(o, 'soon'); await p.fly([o.chip.right, o.a.at], 'ask', 420); o.a.set('ok', '✓'); await p.fly([o.a.at, o.b.at], stop ? 'bad' : 'ask', 420);
    if (stop) { o.b.set('bad', '×'); o.chip.state('bad'); p.say(`${stop.what}. ${stop.why}`); await p.wait(2600); } else if (soon) { o.b.set('warn', '!'); p.say(soon.what + '. It still works, but not for long.'); await p.wait(2200); } else o.b.set('ok', '✓'); }
  const block = now.found.find(f => f.level === 'drain'); if (block) { p.say('Now every machine has to be emptied once, to get the new version …'); await p.wait(1800); const o = w.list.find(o => block.what.startsWith(o.name + ':')); o?.chip.state('bad'); o?.a.set('bad', '×'); w.old.state('bad'); p.say(`${block.what}. ${block.why}`); await p.wait(4200); }
  p.say(`${fix(now)} to fix before the upgrade. All of it was found on a copy, and nobody had to be woken up.`); }); });
view.note.textContent = 'Choose a shop and send it to the new version.';
