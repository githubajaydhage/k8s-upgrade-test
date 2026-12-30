# Kubernetes upgrade test

**Two real runs: https://githubajaydhage.github.io/k8s-upgrade-test/**

Teams put off Kubernetes upgrades because nobody knows what will break. Lists of removed features only say what could. This tool tries it on a copy: it starts the version you run and the version you want, applies your manifests to both, and compares.

```
$ node upgrade.mjs --from 1.24 --to 1.27 example/old

Breaks with the upgrade
  PodDisruptionBudget shop: policy/v1beta1 is gone
  ...
```

## Architecture

Two small clusters start next to each other, one with the version you run and one with the version you want. Every object goes to both, and the difference is the answer. On the page you can click through the same map, with the code behind every part: https://githubajaydhage.github.io/k8s-upgrade-test/#architecture

```mermaid
flowchart LR
  files["Your manifests"]
  old["The version you run"]
  you["You or a pipeline"]
  tool["The tool"]
  report["Report"]
  hub["Docker Hub"]
  next["The version you want"]
  you --> tool
  files --> tool
  tool --> old
  tool --> next
  old --> report
  next --> report
  hub --> tool
```

**Follow one object, step by step**

1. You ask for a test from 1.24 to 1.27.
2. The tool looks up the newest patch of both versions and starts one cluster of each.
3. It reads a disruption budget that was written years ago.
4. The old version takes it. So it is not broken today.
5. The new version refuses it, because it does not know this kind any more. The check is strict: a single unknown field counts too.
6. The error of Kubernetes becomes a sentence that says what to do.
7. One more question goes to the old cluster: can every machine be emptied? A budget that allows no pod to stop would block the upgrade.

## What it finds

1. **Breaks with the upgrade:** the new version refuses an object that the old one accepts, because an API or a field is gone.
2. **Blocks the upgrade:** a disruption budget allows no pod to stop, so no machine can be emptied. The upgrade then hangs until somebody steps in.
3. **Breaks with a later version:** the warnings of the new API server, which usually scroll by unread.

## Use it

```
npx github:githubajaydhage/k8s-upgrade-test --from 1.36 --to 1.37 manifests/
```

It needs docker, kind and kubectl, creates two small clusters of its own and removes them again. Your cluster is not touched. In a pipeline:

```yaml
- uses: githubajaydhage/k8s-upgrade-test@main
  with:
    from: '1.36'
    to: '1.37'
    files: manifests/
```

It ends with an error when something breaks or blocks, and passes when there are only hints about later versions.

## What it does not see

- Objects that need a type from an operator. Put the custom resource definitions in the same folder, and they are tried first.
- What your cloud changes in its own version of Kubernetes.
- How your own programs talk to the Kubernetes API. For those, look at the metric `apiserver_requested_deprecated_apis` of your cluster.
