# Aegis Governance for Rancher

**AI Governance inside Rancher.** One page, **Controls**, answers one question: is anything wrong, and is each AI risk covered? Each control is an AI risk, the live Kubernetes objects behind it, and the Git commit Fleet synced them from. The page reads status from the cluster and reports what it finds. It never claims a control works.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/controls-dark.png">
  <img alt="The Controls page: the most pressing line, one filter line, and the controls grouped worst first" src="docs/images/controls-light.png">
</picture>

<sub>Every screenshot uses the extension's built-in sample data in a stand-in frame with Rancher's own theme styles, not a real cluster.</sub>

| | |
|---|---|
| **Runs in** | Rancher Prime 2.15.4, as a UI extension (Vue 3, `@rancher/shell` 3.0.12) |
| **Reads** | Kubewarden, agentgateway, NeuVector, k3k (SUSE Virtual Clusters), Fleet and the CIS scan, through the shell's Steve store |
| **Shows on** | The `local` cluster only, as **AI Governance > Controls**. Other clusters get no menu entry, no list column and no reads |
| **Maps to** | OWASP Top 10 for LLM Applications 2026, with the 2025 id alongside, plus your own platform rows |
| **Writes** | Nothing: it has no backend, makes no network calls, and never changes the cluster or Git |
| **Holds** | No content of any one lab. The control map lives in the cluster, and the bundled sample uses made-up names and `example.com` |

## Why

AI governance usually lives in a spreadsheet that says a control is in place. This page shows what the cluster itself reports: the admission policy's applied mode, whether the gateway accepted the guardrail policy, whether the bundle that carries it is Ready, and at which commit. When the cluster cannot answer, the control reads **No data** instead of guessing.

## A tour

### The Controls page

From the top:

- **The page bar:** "Controls 16", and how fresh the reading is: "Read 12s ago · map from Git 3f2a9c1, Dec 12, 2026".
- **The most pressing thing, in one sentence**, with at most two buttons: "Prompt injection is failing. AgentgatewayPolicy policy-guardrails reports Accepted False." When nothing needs you, it says so.
- **One filter line:** a toggle per group that has rows ("All 16 · Settling 3 · Open gaps 5 · In force 4"), one text box and a live count.
- **One line on what changed** since you opened the page: "ai-no-privileged was edited outside Git. Fleet put it back 9s later." Show all lists the rest.
- **The controls, grouped worst first:** Failing, Settling, No data, Open gap, In force, Set in Git. Empty groups are hidden. Each row leads with a plain name ("Prompt injection"), says one sentence about it, and keeps the id and OWASP code muted at the right.
- **A health line:** "All 4 sources read", or which source was not read and why.

### One control

Click a row, or press Enter, to open its peek. At 1000px of page width and up it is a column beside the list; below that it is a full-height sheet with a Back button. The peek is the whole record:

- The plain name, the ids ("C01 · LLM01:2026 · was LLM01:2025"), the status and its sentence.
- **What it protects:** the risk, what it means in one plain sentence, NIST, and what else it maps to.
- **In the cluster:** each object by layer, with its status. The chevron opens what the status was read from and the synced commit.
- **Proved by gates:** each gate with its recorded result ("Passed Dec 12, 2026", "Failed ...", "Not recorded") and a button that copies its command.
- **How to fix**, when the control has an open gap. See below.
- **Budgets and tenants** and **Audit**, only for controls that have them.
- **Live spec** and **Sources**, folded away until you open them.

<img alt="The peek as a column: name, ids, status, what it protects, objects by layer, gates" src="docs/images/peek-column.png" width="760">

<img alt="The peek as a sheet on a narrow page, with a Back button" src="docs/images/peek-sheet.png" width="560">

### How to fix

A control with an open gap gets a **How to fix** button, which jumps to that section of the peek. It has the steps, what done looks like, and the files, linked at the map's commit. Its buttons copy text and change nothing:

- **Copy to fix** copies a ready-to-paste prompt for Claude Code.
- **Copy gate command** copies each gate's command and pass condition.
- **Ask Liz**, shown when the Rancher AI Assistant is installed, opens her panel with the control as context.

A fix that needs sign-off first (for example, promoting a NeuVector rule to Protect) reads **Needs triage**. It says why and offers **Copy for triage** instead of a fix prompt. A fix that is a setting outside Git lists its steps instead.

### On the cluster dashboard

The `local` cluster's dashboard gets a ring with one segment per control, "7 of 16 in force" in the middle, the most pressing line, and one link: **Open AI Governance**.

<img alt="The dashboard card: the ring, the count in force and the most pressing line" src="docs/images/dashboard-card.png" width="420">

The extension also adds an **In force** column to the Kubewarden ClusterAdmissionPolicy, ClusterAdmissionPolicyGroup and agentgateway AgentgatewayPolicy lists on the `local` cluster. Click a chip for its facts, the bundle commit and the controls that name the object.

## Reading the status words

Status is always a dot and a word, never colour alone.

| Word | Dot | Meaning |
|---|---|---|
| **In force** | green | Rancher reports it active: every fact it needs was read from status and reads True |
| **Set in Git** | blue | Defined in Git; the object has no status to read (NeuVector rules, VirtualClusterPolicies, a monitor-mode policy) |
| **Settling** | amber | Applied, still catching up: applied mode differs from spec, status behind spec, or a quota line at 90% or more |
| **Failing** | red | Rancher reports a problem: a condition reads False |
| **No data** | grey outline | Could not be read: the type is not in the cluster, the object is not there, or it has no status yet. No data never turns green |

An open gap is not a status. A control with a gap and nothing worse sits in the **Open gap** group and keeps its own status word. "Accepted" means the agentgateway controller took the policy; it says nothing about what the proxy did with a request. Audit counts describe resources already running and never change a status.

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
  ui["AI Governance in Rancher<br/>(read-only)"]

  matrix --> gen
  gates --> gen
  manifests --> gen
  gen --> cm
  manifests -- "Fleet" --> objects
  cm -- "Steve watch" --> ui
  objects -- "Steve watch" --> ui
```

- **The map comes from Git.** `scripts/gen-controls.js` reads a control matrix in your repo at one pinned commit, follows the file paths each row names, and records which objects the row is about. It never records a mode or a status. The cluster carries the result as a ConfigMap, so the extension bundle holds no content of yours.
- **The state comes from the cluster.** Every read goes through the shell's Steve store (`cluster/findAll`, `cluster/find`, both of which open watches). The extension never reads `pods/log` or Secrets, never goes through a service or pod proxy, and never calls the GitHub API; GitHub appears only as plain links.
- **Drift shows up in the browser.** The first time the page sees an object it hashes the spec. A watch event that changes the hash is an edit, and one that brings it back is a restore. The drift line folds the two into one sentence ("ai-no-privileged was edited outside Git. Fleet put it back 9s later.") and keeps the rest, with commit moves and Fleet "modified" records, for as long as the tab is open. Fleet's own GitRepo and BundleDeployment specs are not hashed, since every sync rewrites them.

Object shapes, type ids and open questions: [docs/object-shapes.md](docs/object-shapes.md).

## How the fix section works

A control gets the button when it has a gap, or an entry in the matrix's optional `## Remediation` table. That table gives each row an open item, a fix type (`PR`, `Checklist` or `Needs triage`), a proof gate and a done-when line. For a `Needs triage` row it also names the escalation item. The generator refuses a proof gate that `docs/gates.md` does not define.

- **Copy to fix** copies a prompt for a Claude Code session in your repo: branch, make the change, run the repo's validation to 0 FAIL, open a pull request, then run the named gates after the merge.
- **Ask Liz** registers the control as AI context through the shell's `ui-context` store, puts the question in Liz's input box and opens her panel. The input box and the panel are internals of rancher-ai-ui 1.1.1, so later versions are untested. Without Liz the button is not shown.
- **Copy gate command** copies each gate's command and pass condition.

The escalation guard reads **Needs triage** when a fix touches anything that needs sign-off before a pull request: a new third-party service, a PodSecurity exemption, NeuVector Protect, leaving the supported versions, a higher data tier, or exposure beyond the LAN. The map names the item, and the guard also reads the gap text for the same topics.

## Keyboard and links

The page uses the keys Rancher's own lists already use, and no others:

- `/` focuses the filter box.
- `j` and `k` move through the rows the filter shows. With a peek open they step the peek.
- Enter opens the peek for the selected row, and Esc closes it.

Keys stand down while you type and while another dialog is open. Cmd+K and Ctrl+K stay Rancher's resource search.

The open control is part of the path (`.../aegis-governance/controls/C04`), and the filters are in the query (`?status=gap`, `?q=tenant`), so a link or a reload lands on the same screen. Links from before 0.5.0 still work: the `ledger` path is an alias, `?row=C04` opens `controls/C04`, and `?fix=C04` opens it on How to fix.

## The Software Factory page

The Software Factory page (`pages/Factory.vue`) follows each change from request to running code across nine stations. In 0.5.0 it is hidden and its URL lands on Controls, because the lab does not carry a change map yet; it returns, restyled as **Changes**, once it does. Its generator, `scripts/gen-factory.js`, still works as described in the next section.

## The change map

The Software Factory page (hidden in 0.5.0, see below) reads ConfigMap `cattle-ui-plugin-system/aegis-factory-changes`, key `changes.json`. `scripts/gen-factory.js` writes it from `factory/changes/<id>/change.yaml` (schema `aegis-factory-change/v1`) at one pinned commit, the same way the control map is made:

```bash
yarn gen-factory --lab <path to repo> --commit <40-hex> --repo <owner/name> [--observability-url <https URL>] --out factory-configmap.yaml
yarn gen-factory --lab <path to repo> --commit <40-hex> --repo <owner/name> [--observability-url <https URL>] --out factory-configmap.yaml --check
```

It refuses a record that breaks the schema and a title that uses a banned word. It leaves the requester out of the map. A repo with no `factory/changes/` gives a map with no changes, and the page then says so.

## The control map

The map lives in the cluster as ConfigMap `cattle-ui-plugin-system/aegis-governance-controls`, key `controls.json`. Without it, the page and the card say so and show nothing else.

```bash
yarn gen-controls --lab <path to repo> --commit <40-hex> --repo <owner/name> --out controls-configmap.yaml
yarn gen-controls --lab <path to repo> --commit <40-hex> --repo <owner/name> --out controls-configmap.yaml --check
```

From 0.5.0 each gate the map names also carries its recorded result, read from the Status column of `docs/gates.md`: `pass` or `fail` with the date, `open`, or `unknown`. Only a cell that starts with `**PASS, YYYY-MM-DD**`, `passed YYYY-MM-DD`, `FAIL YYYY-MM-DD` or `open` is read. Anything else, a partial or superseded result included, is `unknown`, and the page says "Not recorded". The map still carries each row's demo cue for the run of show; the page does not show it.

The generator reads the repo only with `git show` and `git ls-tree`, so uncommitted edits are ignored. It also refuses to write a map whose shown text uses a word the UI must not say. A viewer needs `get`, `list` and `watch` on that ConfigMap and on every type the map names.

From 0.4.0 the extension lists only the 13 kinds the generator writes (`TRACKED_KINDS` in `scripts/controls-lib.js`). A map edited by hand to name any other type, Secret included, gets a grey chip for that object and no list call.

## Try it without a cluster

Open the page with `?aegis-fixtures=1` to see every screen with sample objects, sample commits and the sample map; `?aegis-fixtures=0`, or the page's **Use live data** link, turns it off. A line under the page bar says the data is sample data, and the drift line gets a link that edits a sample policy and reverts it six seconds later. The list-page column and the dashboard card always read the live cluster.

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
- A command palette. Rancher already owns Cmd+K, and the dashboard card is the overview.
- Opening or merging a pull request from the page. The page links to GitHub and never writes.
