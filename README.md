# Kubernetes upgrade test

**Two real runs: https://githubajaydhage.github.io/k8s-upgrade-test/**

Teams put off Kubernetes upgrades because nobody knows what will break. Lists of removed features only say what could. This tool tries it on a copy: it starts the version you run and the version you want, applies your manifests to both, and compares.

```
$ node upgrade.mjs --from 1.24 --to 1.27 example/old

Breaks with the upgrade
  PodDisruptionBudget shop: policy/v1beta1 is gone
  ...
```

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
