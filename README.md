# aegis-governance: an AI Governance Ledger for Rancher

A Rancher UI extension. It shows one row per control in a control map (OWASP LLM 2026 risks plus platform rows), with the live state of the Kubernetes objects behind each row and the commit Fleet synced them from.

It is tested against Rancher Prime 2.15.4 only. The control map is not in this repo: the cluster carries it as a ConfigMap (see [The control map](#the-control-map)).

## What it adds to Rancher

| Where | What |
|---|---|
| Cluster Explorer side menu | **AI Governance > Ledger**, a cluster-level product (legacy DSL, `inStore: 'cluster'`) |
| Ledger page | One row per control: the risk, a chip for every object the row names, the demo beat and the gap. The header shows the synced commit of three GitRepos, how many `fleet-local` bundles are Ready, and the Kubewarden audit totals |
| Row drawer | Files linked at the map's commit; each object with the facts its chip read; declared tenant budgets and request guards parsed from the live spec; quota used against hard for each tenant namespace; audit findings per policy; the live spec of any object as YAML |
| Session strip | Every spec edit and restore, commit move and Fleet modified record this browser tab has seen since the page opened |
| "In force" column | On the ClusterAdmissionPolicy, ClusterAdmissionPolicyGroup and AgentgatewayPolicy lists. Click a chip for its facts, the bundle commit and the Ledger rows that name the object |
| Cluster dashboard card | On `local`: a dot per row, a count per colour, the synced commits |

## How to read a chip

| Colour | Meaning |
|---|---|
| Green | Every fact the chip needs was read from status and reads True, for example `protect · reachable` or `Accepted · Attached` |
| Blue | Declared or a plain reading: NeuVector rules and VirtualClusterPolicies have no status; a reachable monitor-mode policy; a CIS scan with 0 fail; quota used against hard |
| Amber | Read but not settled: applied mode differs from spec, status behind spec, phase not Ready, a quota line at 90% or more, a namespace label that disagrees with the k3k Cluster, or a spec this tab saw change |
| Red | A condition reads False |
| Grey | Missing data: the type is not in the cluster, the object is not there, it has no status yet, or a list could not be read. Grey never turns green |

The UI never claims a control works. Its words are mode, reachable, Accepted, Attached, bundle Ready, declared, edited and restored. "Accepted" means the agentgateway controller took the policy; it says nothing about what the proxy did with a request. Audit counts describe resources already running and never change a chip's colour.

## Where the data comes from

All reads go through the shell's Steve cluster store (`cluster/findAll` and `cluster/find`, which open watches). The extension never calls `pods/log`, a service or pod proxy, a Secret or the GitHub API, and it has no backend. GitHub appears only as plain links.

Drift is spotted in the browser. The first time the page sees an object it hashes the spec; a watch event that changes the hash is EDITED, and one that brings it back is RESTORED. If a revert lands before the browser sees the edit, the strip says the spec changed twice and now matches the load copy. Fleet's own GitRepo and BundleDeployment specs are not hashed, since every sync rewrites them.

Shapes, type ids and open questions: [docs/object-shapes.md](docs/object-shapes.md).

## The control map

The map lives in the cluster as ConfigMap `cattle-ui-plugin-system/aegis-governance-controls`, key `controls.json`. Without it the Ledger and the card show a notice and nothing else.

`scripts/gen-controls.js` builds it from a `docs/control-matrix.md` in any Git repo, at one pinned commit. It reads that repo only with `git show` and `git ls-tree`. For each row it takes the file paths in the control column, reads those YAML files at the same commit, and keeps the objects of the kinds the extension reads. The map names objects; it never supplies a mode or a status. It refuses to write a map whose shown text uses a word the UI must not say.

```bash
yarn gen-controls --lab <path to repo> --commit <40-hex> --repo <owner/name> --out controls-configmap.yaml
yarn gen-controls --lab <path to repo> --commit <40-hex> --repo <owner/name> --out controls-configmap.yaml --check
```

A viewer needs `get`, `list` and `watch` on that ConfigMap besides the object types above.

## Fixture mode

Every screen with fake objects, fake commits and a made-up sample map, for a demo without a cluster. Open the Ledger with `?aegis-fixtures=1`; `?aegis-fixtures=0` turns it off. Only the Ledger switches it on; the list column and the dashboard card always read the live cluster. The session strip gets a button that edits the sample guardrails policy and reverts it six seconds later. A banner says the data is fake.

## Develop

Node 24, Yarn 1. `@rancher/shell` is pinned to exactly 3.0.12, because Rancher 2.15.4 ships 3.0.12-rc.7.

```bash
yarn install
yarn test
yarn lint
yarn build-pkg aegis-governance
```

Against a running Rancher (not tried yet):

```bash
API=https://<rancher-host> yarn dev
```

## Ship

Rancher's plugin cache fetches the built files over HTTPS, so they are committed here under `extensions/aegis-governance/<version>/` with a `.tgz` of the same tree and a `.sha256` list.

```bash
yarn package-extension                      # rebuild extensions/ reproducibly
yarn render-uiplugin <40-hex commit>        # the UIPlugin manifest, both URLs pinned to that commit
yarn verify-published <40-hex commit>       # fetch the files at that commit and check every hash
```

Pin to a commit, never a branch: the UIPlugin has no hash field, so the commit in both URLs is the only content pin. Apply the manifest with Fleet `correctDrift` so a hand edit rolls back.

## Not in this version

- Live guardrail hits and budget left. Those need pod logs or proxy memory, and the extension reads neither.
