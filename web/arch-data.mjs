// The parts, the steps and the setup that arch.mjs shows
export default {
 "lead": "Two small clusters start next to each other, one with the version you run and one with the version you want. Every object goes to both, and the difference is the answer.",
 "parts": {
  "files": {
   "at": "2 1",
   "name": "Your manifests",
   "what": "Files or whole folders. They are split into single objects, and empty parts are skipped.",
   "code": {
    "file": "upgrade.mjs",
    "line": 11,
    "lines": 1,
    "text": "export function documents(text) { return text.split(/^---.*$/m).map(d => d.trim()).filter(d => d.replace(/^\\s*#.*$/gm, '').trim()); }"
   }
  },
  "old": {
   "at": "3 1",
   "name": "The version you run",
   "what": "A small cluster in a container. It shows what works today, so old problems are not mixed up with new ones.",
   "code": {
    "file": "upgrade.mjs",
    "line": 42,
    "lines": 6,
    "text": "for (const c of [old, next]) {\n  log(`Starting Kubernetes ${c.version}`);\n  const image = 'kindest/node:' + newest(c.version), made = run('kind', ['create', 'cluster', '-q', '--name', c.name, '--image', image, '--wait', '120s']);\n  if (!made.ok) throw new Error(`No cluster with ${image}: ${made.text.slice(-400)}`);\n  c.is = JSON.parse(k(c, ['version', '-o', 'json']).out).serverVersion.gitVersion;\n}"
   }
  },
  "you": {
   "at": "1 2",
   "name": "You or a pipeline",
   "what": "Say which version you run, which one you want, and where your manifests are."
  },
  "tool": {
   "at": "2 2",
   "name": "The tool",
   "what": "One file without any libraries. It starts the clusters, compares, explains and cleans up.",
   "code": {
    "file": "upgrade.mjs",
    "line": 57,
    "lines": 6,
    "text": "for (const o of objects) {\n  const before = put(old, o), after = put(next, o), add = x => found.push({ ...x, file: o.file }); // the same object, on both versions\n  if (!before.ok) { already++; add({ level: 'stop', what: `${o.label}: refused already today`, why: before.text.replace(/\\s+/g, ' ').slice(0, 300) }); }\n  else if (after.ok) warnings(o.label, after.text).forEach(add);\n  else add(verdict(o.label, after));\n}"
   }
  },
  "report": {
   "at": "4 2",
   "name": "Report",
   "what": "What breaks, what blocks and what breaks later, each with a reason. It ends with an error when something has to be fixed first, so a pipeline stops.",
   "code": {
    "file": "upgrade.mjs",
    "line": 9,
    "lines": 1,
    "text": "export const LEVELS = { stop: 'Breaks with the upgrade', drain: 'Blocks the upgrade', soon: 'Breaks with a later version' };"
   }
  },
  "hub": {
   "at": "1 3",
   "name": "Docker Hub",
   "what": "Holds a ready cluster image for every version of Kubernetes. The tool picks the newest patch of the version you named.",
   "code": {
    "file": "upgrade.mjs",
    "line": 78,
    "lines": 3,
    "text": "const url = `https://hub.docker.com/v2/repositories/kindest/node/tags?page_size=100&name=v${version}.`;\nconst tags = JSON.parse(execFileSync('curl', ['-sfL', '--retry', '3', url], { encoding: 'utf8' })).results.map(t => t.name).filter(t => /^v\\d+\\.\\d+\\.\\d+$/.test(t) && …\nif (!tags.length) throw new Error(`kind has no image for Kubernetes ${version}`);"
   }
  },
  "next": {
   "at": "3 3",
   "name": "The version you want",
   "what": "The same small cluster with the new version. It refuses whatever it does not know any more, and warns about what comes next."
  }
 },
 "links": [
  "you tool",
  "files tool",
  "tool old",
  "tool next",
  "old report",
  "next report",
  "hub tool"
 ],
 "flows": [
  {
   "name": "Follow one object",
   "steps": [
    {
     "path": "you tool",
     "say": "You ask for a test from 1.24 to 1.27.",
     "run": "node upgrade.mjs --from 1.24 --to 1.27 example/old"
    },
    {
     "path": "hub tool",
     "say": "The tool looks up the newest patch of both versions and starts one cluster of each."
    },
    {
     "path": "files tool",
     "say": "It reads a disruption budget that was written years ago.",
     "code": {
      "file": "example/old/shop.yaml",
      "line": 12,
      "lines": 4,
      "text": "apiVersion: policy/v1beta1\nkind: PodDisruptionBudget\nmetadata: { name: shop }\nspec: { minAvailable: 2, selector: { matchLabels: { app: shop } } }"
     }
    },
    {
     "path": "tool old",
     "say": "The old version takes it. So it is not broken today."
    },
    {
     "path": "tool next",
     "say": "The new version refuses it, because it does not know this kind any more. The check is strict: a single unknown field counts too.",
     "code": {
      "file": "upgrade.mjs",
      "line": 55,
      "lines": 1,
      "text": "const found = [], put = (c, o) => k(c, ['apply', '--server-side', '--force-conflicts', '--validate=strict', '-f', '-'], o.text);"
     }
    },
    {
     "path": "next report",
     "say": "The error of Kubernetes becomes a sentence that says what to do.",
     "code": {
      "file": "upgrade.mjs",
      "line": 17,
      "lines": 2,
      "text": "const gone = answer.text.match(/no matches for kind \"(\\w+)\" in version \"([^\"]+)\"/);\nif (gone) return { level: 'stop', what: `${kind}: ${gone[2]} is gone`, why: `The new version does not know ${gone[1]} in ${gone[2]} any more. Applying it fails, and …"
     }
    },
    {
     "path": "old report",
     "say": "One more question goes to the old cluster: can every machine be emptied? A budget that allows no pod to stop would block the upgrade.",
     "code": {
      "file": "upgrade.mjs",
      "line": 28,
      "lines": 1,
      "text": "export function drains(budgets) {"
     }
    }
   ]
  }
 ],
 "setup": [
  {
   "has": "you files",
   "say": "You need docker, kind, kubectl and Node. Nothing is installed, and your own cluster is not touched."
  },
  {
   "has": "tool hub old next report",
   "say": "Run it on your manifests, with the version you run and the one you want.",
   "run": "npx github:githubajaydhage/k8s-upgrade-test --from 1.36 --to 1.37 manifests/"
  },
  {
   "has": "files",
   "say": "With Helm, write the manifests to a file first.",
   "run": "helm template . > all.yaml\nnpx github:githubajaydhage/k8s-upgrade-test --from 1.36 --to 1.37 all.yaml"
  },
  {
   "has": "you report",
   "say": "In a pipeline, it fails a pull request that would not survive the next upgrade. Put this in a workflow.",
   "run": "- uses: githubajaydhage/k8s-upgrade-test@main\n  with:\n    from: '1.36'\n    to: '1.37'\n    files: manifests/"
  }
 ],
 "real": [
  "Objects of an operator need their definitions. Put the custom resource definitions in the same folder, and they go first.",
  "Your cloud changes a few things in its Kubernetes. Read its release notes as well.",
  "For programs that talk to the Kubernetes API themselves, look at the metric `apiserver_requested_deprecated_apis` of your cluster."
 ],
 "repo": "k8s-upgrade-test",
 "commit": "9db5e46930d1"
};
