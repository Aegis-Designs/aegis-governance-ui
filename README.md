# Aegis Governance for Rancher

**An AI Governance Ledger inside Rancher.** One row per AI risk, the live Kubernetes objects that control it, and the Git commit Fleet synced them from. It reads status from the cluster and reports what it finds. It never claims a control works.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/ledger-dark.png">
  <img alt="The Ledger: a ring with one segment per control, the five tones as filters, the Git sync panel, and the controls as cards" src="docs/images/ledger-light.png">
</picture>

<sub>Every screenshot here uses the extension's built-in sample map and sample objects (fixture mode), not a real cluster.</sub>

| | |
|---|---|
| **Runs in** | Rancher Prime 2.15.4, as a UI extension (Vue 3, `@rancher/shell` 3.0.12) |
| **Reads** | Kubewarden, agentgateway, NeuVector, k3k (SUSE Virtual Clusters), Fleet and the CIS scan, through the shell's Steve store |
| **Shows on** | The `local` cluster only. Other clusters get no menu entry |
| **Maps to** | OWASP Top 10 for LLM Applications 2026, with the 2025 id alongside, plus your own platform rows |
| **Writes** | Nothing: it has no backend, makes no network calls, and never changes the cluster or Git |

## Why

AI governance usually lives in a spreadsheet that says a control is in place. The Ledger shows what the cluster itself reports: the admission policy's applied mode, whether the gateway accepted the guardrail policy, whether the bundle that carries it is Ready, and at which commit. When the cluster cannot answer, the row turns grey instead of guessing.

## A tour

### Posture at a glance

The ring has one segment per control, in order, coloured by what the cluster says. The five tones beside it are also filters. Under them sit the synced commit of each Fleet GitRepo, how many bundles are Ready, and the Kubewarden audit totals. Every control is a card. Each card shows its chips as a mix ("2 True · 5 declared · 1 not settled") rather than one verdict.

### Opening a control

A card opens in place to list its objects by layer. Pick a chip to see the exact facts it was read from, one level deeper. Esc steps back out one level at a time.

<img alt="An open control card: chips grouped by layer, with one chip's facts shown underneath" src="docs/images/card-open.png" width="760">

### The layer matrix

The same controls against the layers that hold their objects. You can see at a glance which risks rest on one product and which are spread across several. Pick a cell to open that row.

<img alt="The layer matrix: controls against agentgateway, Kubewarden, NeuVector, k3k tenancy, Fleet and CIS scan" src="docs/images/layer-matrix.png" width="760">

### Every detail of one row

The drawer has six tabs:

- **Summary:** the declared tenant budgets and request guards, parsed from the live spec.
- **Objects:** each object with the facts its chip read.
- **Tenants:** quota used against hard for each tenant namespace.
- **Audit:** Kubewarden audit findings per policy.
- **Files:** the files behind the row, linked at the map's commit.
- **Live spec:** any object's spec as YAML.

Previous and next buttons step through the rows, and the breadcrumb shows where you are.

<img alt="The row drawer on its Tenants tab: quota used against hard, one line near its limit in amber" src="docs/images/drawer-tenants.png" width="600">

### Fix this

A control with an open gap gets a **Fix this** button. The brief names the gap, the files involved, the gates that prove the fix (with their commands) and what done looks like. It has three buttons:

- **Copy to fix** copies a ready-to-paste prompt for Claude Code.
- **Ask Liz about this row** opens the Rancher AI Assistant with the row as context.
- **Copy gate command** copies each gate's command and pass condition.

A fix that needs sign-off first (for example, promoting a NeuVector rule to Protect) reads **Needs triage**. Its brief says why and offers **Copy for triage** instead of a fix prompt.

| A fix you can hand to Claude Code | A fix that needs sign-off first |
|---|---|
| <img alt="The Fix this brief for a pull-request fix" src="docs/images/fix-pr.png" width="420"> | <img alt="The Fix this brief for a fix that needs triage" src="docs/images/fix-triage.png" width="420"> |

### The Software Factory page

A second page, **AI Governance > Software Factory**, follows each change from request to running code. It has nine lanes: Intake, Plan, Build, Test, Secure, Review, Release, Operate and Govern. Each change record in your repo gets one card, in the lane of the station it has reached. Open a card to see all nine readings, the facts each one was read from, and links to the spec, the pull request, the branch, the issue, SUSE Observability and the Ledger rows behind it.

The record's `status` field places a card. Live objects move it on: a preview moves from Test to Secure once its Fleet bundle reads Ready, and a released change sits in Release until its preview bundle is gone. The station readings come from these sources:

| Station | Read from |
|---|---|
| Intake, Plan | The record in Git: its issue number, its files at the map's commit |
| Build, Review | The record's `status` field. The branch and the pull request are links, not reads |
| Test | GitRepo `fleet-default/factory-previews` and the bundle Fleet makes for `factory/previews/<id>/` |
| Secure | Kubewarden, NeuVector and agentgateway objects in the Ledger rows that cite the change's gates |
| Release | The other GitRepos in `fleet-default` |
| Operate | The k3k Cluster named after the change's tenant |
| Govern | The tone of the Ledger rows that cite the change's gates |

Two stations have dashed **planned** boxes: building and signing images in Build, and in-cluster CI in Test. Nothing behind them exists yet, so they read nothing. With no preview GitRepo in the cluster, Test reads grey, as every other station does when it has nothing to read.

### On the cluster dashboard

The `local` cluster's dashboard gets the same ring, a link straight to each control, and the synced commits.

<img alt="The dashboard card: the ring, a count per tone, a link per control and the synced commits" src="docs/images/dashboard-card.png" width="420">

The extension also adds an **In force** column to the Kubewarden ClusterAdmissionPolicy, ClusterAdmissionPolicyGroup and agentgateway AgentgatewayPolicy lists. Click a chip for its facts, the bundle commit and the Ledger rows that name the object.

## Reading the colours

| Tone | Shape | Meaning |
|---|---|---|
| Green | filled dot | Every fact the chip needs was read from status and reads True, for example `protect · reachable` or `Accepted · Attached` |
| Blue | ring | Declared, or a plain reading: NeuVector rules and VirtualClusterPolicies have no status; a monitor-mode policy that is reachable; a CIS scan with 0 fail; quota used against hard |
| Amber | triangle | Read but not settled: applied mode differs from spec, status behind spec, phase not Ready, a quota line at 90% or more, a namespace label that disagrees with the k3k Cluster, or a spec this tab saw change |
| Red | square | A condition reads False |
| Grey | dashed ring, hatched | Missing data: the type is not in the cluster, the object is not there, it has no status yet, or a list could not be read. Grey never turns green |

The shape carries the tone as well as the colour, so the page reads on a projector and for colour-blind viewers. The UI keeps to a few words: mode, reachable, Accepted, Attached, bundle Ready, declared, edited and restored. "Accepted" means the agentgateway controller took the policy; it says nothing about what the proxy did with a request. Audit counts describe resources already running and never change a chip's colour.

## How it works

```mermaid
flowchart LR
  subgraph git["Your Git repo"]
    matrix["docs/control-matrix.md"]
    gates["docs/gates.md"]
    manifests["Policies and manifests"]
  end
  gen["scripts/gen-controls.js<br/>(pinned commit)"]
  subgraph cluster["Cluster"]
    cm["ConfigMap<br/>aegis-governance-controls"]
    objects["Kubewarden, agentgateway,<br/>NeuVector, k3k, Fleet, CIS"]
  end
  ledger["Ledger in Rancher<br/>(read-only)"]

  matrix --> gen
  gates --> gen
  manifests --> gen
  gen --> cm
  manifests -- "Fleet" --> objects
  cm -- "Steve watch" --> ledger
  objects -- "Steve watch" --> ledger
```

- **The map comes from Git.** `scripts/gen-controls.js` reads a control matrix in your repo at one pinned commit, follows the file paths each row names, and records which objects the row is about. It never records a mode or a status. The cluster carries the result as a ConfigMap, so the extension bundle holds no content of yours.
- **The state comes from the cluster.** Every read goes through the shell's Steve store (`cluster/findAll`, `cluster/find`, both of which open watches). The extension never reads `pods/log` or Secrets, never goes through a service or pod proxy, and never calls the GitHub API; GitHub appears only as plain links.
- **Drift shows up in the browser.** The first time the page sees an object it hashes the spec. A watch event that changes the hash is EDITED, and one that brings it back is RESTORED. The session strip lists these, along with commit moves and Fleet "modified" records, for as long as the tab is open. Fleet's own GitRepo and BundleDeployment specs are not hashed, since every sync rewrites them.

Object shapes, type ids and open questions: [docs/object-shapes.md](docs/object-shapes.md).

## How Fix this works

A row gets the button when it has a gap, or an entry in the matrix's optional `## Remediation` table. That table gives each row an open item, a fix type (`PR`, `Checklist` or `Needs triage`), a proof gate and a done-when line. For a `Needs triage` row it also names the escalation item. The generator refuses a proof gate that `docs/gates.md` does not define.

- **Copy to fix** copies a prompt for a Claude Code session in your repo: branch, make the change, run the repo's validation to 0 FAIL, open a pull request, then run the named gates after the merge.
- **Ask Liz about this row** registers the row as AI context through the shell's `ui-context` store, puts the question in Liz's input box and opens her panel. The input box and the panel are internals of rancher-ai-ui 1.1.1, so later versions are untested. Without Liz, the question is copied instead.
- **Copy gate command** copies each gate's command and pass condition.

The escalation guard reads **Needs triage** when a fix touches anything that needs sign-off before a pull request. Those items are a new third-party service, a PodSecurity exemption, NeuVector Protect, leaving the supported versions, a higher data tier, and exposure beyond the LAN. The map names the item, and the guard also reads the gap text for the same topics. A `Checklist` row (a setting outside Git, such as a GitHub ruleset) lists its steps instead of a prompt. The brief has a deep link: `?fix=C04`.

## Keyboard and links

`j` and `k` move between cards, or between rows while the drawer is open. Enter opens a card, `o` opens the drawer, `/` jumps to the filter box, and Esc steps back out one level at a time: brief, object, drawer, chip facts, open card, then filters.

Filters, the view, the open row and an open brief all live in the URL (`tone`, `layer`, `gap`, `q`, `view=matrix`, `row`, `fix`), so a link or a reload lands on the same screen.

## The change map

The Software Factory page reads ConfigMap `cattle-ui-plugin-system/aegis-factory-changes`, key `changes.json`. `scripts/gen-factory.js` writes it from `factory/changes/<id>/change.yaml` (schema `aegis-factory-change/v1`) at one pinned commit, the same way the control map is made:

```bash
yarn gen-factory --lab <path to repo> --commit <40-hex> --repo <owner/name> [--observability-url <https URL>] --out factory-configmap.yaml
yarn gen-factory --lab <path to repo> --commit <40-hex> --repo <owner/name> [--observability-url <https URL>] --out factory-configmap.yaml --check
```

It refuses a record that breaks the schema and a title that uses a banned word. It leaves the requester out of the map. A repo with no `factory/changes/` gives a map with no changes, and the page then says so.

## The control map

The map lives in the cluster as ConfigMap `cattle-ui-plugin-system/aegis-governance-controls`, key `controls.json`. Without it, the Ledger and the card show a notice and nothing else.

```bash
yarn gen-controls --lab <path to repo> --commit <40-hex> --repo <owner/name> --out controls-configmap.yaml
yarn gen-controls --lab <path to repo> --commit <40-hex> --repo <owner/name> --out controls-configmap.yaml --check
```

The generator reads the repo only with `git show` and `git ls-tree`, so uncommitted edits are ignored. It also refuses to write a map whose shown text uses a word the UI must not say. A viewer needs `get`, `list` and `watch` on that ConfigMap and on every type the map names.

From 0.4.0 the extension lists only the 13 kinds the generator writes (`TRACKED_KINDS` in `scripts/controls-lib.js`). A map edited by hand to name any other type, Secret included, gets a grey chip for that object and no list call.

## Try it without a cluster

Open the Ledger or the Software Factory page with `?aegis-fixtures=1` to see every screen with fake objects, fake commits, the sample map and nine sample changes; `?aegis-fixtures=0` turns it off. A banner says the data is fake, and the Ledger's session strip gets a button that edits a sample policy and reverts it six seconds later. Only those two pages switch into fixture mode. The list column and the dashboard card always read the live cluster.

## Develop

Node 24 and Yarn 1. `@rancher/shell` is pinned to exactly 3.0.12, because Rancher 2.15.4 ships 3.0.12-rc.7.

```bash
yarn install
yarn test
yarn lint
yarn build-pkg aegis-governance
```

## Ship

Rancher's plugin cache fetches the built files over HTTPS, so each version is committed under `extensions/aegis-governance/<version>/`, with a `.tgz` of the same tree and a `.sha256` list.

```bash
yarn package-extension                      # rebuild extensions/ reproducibly
yarn render-uiplugin <40-hex commit>        # the UIPlugin manifest, both URLs pinned to that commit
yarn verify-published <40-hex commit>       # fetch the files at that commit and check every hash
```

Pin to a commit, never a branch. The UIPlugin has no hash field, so the commit in both URLs is the only content pin. Apply the manifest with Fleet `correctDrift` so a hand edit rolls back.

## Not in this version

- Live guardrail hits and budget left. Those need pod logs or proxy memory, and the extension reads neither.
- Opening or merging a pull request from the Software Factory page. The page links to GitHub and never writes.
