const $ = id => document.getElementById(id), el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids); return n; };
const LEVELS = [['stop', 'Breaks with the upgrade', 'bad'], ['drain', 'Blocks the upgrade', 'warn'], ['soon', 'Breaks with a later version', 'info']];
const RUNS = [['old.json', 'A shop nobody touched for years'], ['today.json', 'The same shop, up to date']], short = v => v.replace(/^v?(\d+\.\d+).*/, '$1');
const reports = await Promise.all(RUNS.map(async ([file, title]) => ({ title, ...await (await fetch(file)).json() })));
const fix = r => r.found.filter(f => f.level !== 'soon').length;
$('title').textContent = `From Kubernetes ${short(reports[0].from)} to ${short(reports[0].to)}: ${fix(reports[0])} problems found on a copy, not in production.`;
$('reports').append(...reports.map(r => el('section', 'plate report', el('h2', '', r.title, el('span', '', `${r.from} to ${r.to}`)),
  el('p', '', `${r.objects} objects tried on both versions in ${r.seconds} seconds. ${fix(r) ? `${fix(r)} to fix first.` : 'Ready for the upgrade.'}`),
  ...LEVELS.flatMap(([level, title, lamp]) => { const list = r.found.filter(f => f.level === level); return list.length ? [el('h3', '', el('span', `lamp ${lamp}`), title), el('ul', 'found', ...list.map(f => el('li', '', el('b', '', f.what), el('p', '', f.why))))] : []; }))));
$('made').textContent = `Run on ${new Date(reports[0].date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} with the files in the folder "example". The reports are made again with every change and every week.`;
