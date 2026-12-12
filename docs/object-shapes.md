# Object shapes the extension reads

As served by RKE2 v1.36.6, Rancher Prime 2.15.4, Fleet 0.16.4, Kubewarden 1.39 (SUSE Security Admission Controller 1.2.0), NeuVector 5.6.5, agentgateway 1.7, SUSE Virtual Clusters (k3k) 1.2.0, SUSE AI Factory 2.4.0. Object names below are examples.

## CRD plurals and versions

| Group | Resource | Version | Scope |
|---|---|---|---|
| policies.kubewarden.io | clusteradmissionpolicies, clusteradmissionpolicygroups | v1 | cluster |
| agentgateway.dev | agentgatewaypolicies | v1alpha1 | namespaced |
| neuvector.com | nvclustersecurityrules, nvdlpsecurityrules, nvwafsecurityrules | v1 | cluster |
| neuvector.com | nvsecurityrules, nvgroupdefinitions | v1 | namespaced |
| k3k.io | clusters | v1beta1 | namespaced |
| k3k.io | virtualclusterpolicies | v1beta1 | cluster |
| ai-factory.suse.com | aiworkloads | v1alpha1 | namespaced |
| compliance.cattle.io | clusterscans | v1 | cluster |
| fleet.cattle.io | gitrepos, bundles, bundledeployments | v1alpha1 | namespaced |
| openreports.io | reports, clusterreports | v1alpha1 | namespaced, cluster |
| (core) | namespaces, resourcequotas, limitranges, configmaps | v1 | |

## Steve type ids

Steve names a non-core type `<group>.<kind in lower case>` and a core type by its kind in lower case. Rancher's own UI uses that form for `fleet.cattle.io.gitrepo`, `fleet.cattle.io.bundle`, `fleet.cattle.io.bundledeployment` and `compliance.cattle.io.clusterscan` (dashboard `shell/config/types.js`), and kubewarden-ui uses it for `policies.kubewarden.io.clusteradmissionpolicy` and `openreports.io.report`.

The rest are derived from the same rule and were not read from `/v1/schemas`: `policies.kubewarden.io.clusteradmissionpolicygroup`, `agentgateway.dev.agentgatewaypolicy`, the five `neuvector.com.nv*` kinds, `k3k.io.cluster`, `k3k.io.virtualclusterpolicy` and `ai-factory.suse.com.aiworkload`.

The extension never trusts an id. It asks `cluster/schemaFor` first, and a type with no schema renders grey "type not found" with one console warning.

## AgentgatewayPolicy

Conditions sit per ancestor (Gateway API `PolicyAncestorStatus`), not at `status.conditions`:

```yaml
status:
  ancestors:
    - ancestorRef: {group: gateway.networking.k8s.io, kind: Gateway, name: example-gateway, namespace: example-ns}
      controllerName: agentgateway.dev/agentgateway
      conditions:
        - {type: Accepted, status: "True", reason: Valid, observedGeneration: 4}
        - {type: Attached, status: "True", reason: Attached, observedGeneration: 4}
```

A policy that targets an HTTPRoute still reports the Gateway as its ancestor. The chip requires both conditions on every ancestor, and treats a condition whose `observedGeneration` is below `metadata.generation` as stale.

Spec parts the drawer parses:

- Rate limits: `spec.traffic.rateLimit.conditional[]`, each `{condition?, policy.local[]}`. A `local` entry is `{key, requests, burst?, unit: Minutes}` or `{key, tokens, unit: Hours}`. An entry with no `condition` is the fallback.
- Request guards: `spec.backend.ai.promptGuard.request[]`, each `{regex{action, matches?, builtins?}, response{statusCode, message, headers[{name: x-guardrail, value}]}?}`.

## Kubewarden ClusterAdmissionPolicy and ClusterAdmissionPolicyGroup

```yaml
status:
  policyStatus: active
  mode: protect            # the mode the controller applied; compare with spec.mode
  conditions:
    - {type: PolicyActive, status: "True"}
    - {type: PolicyUniquelyReachable, status: "True"}
    - {type: PolicyServerConfigurationUpToDate, status: "True"}
```

## NeuVector CRs

No `status` at all. `policymode` is at `spec.target.policymode` on NvSecurityRule. The UI says "declared" for every NeuVector object.

## Fleet

- `GitRepo.status.commit`, the `Ready` condition and `status.summary.{desiredReady, ready}`.
- Every Bundle and BundleDeployment made from a GitRepo carries the labels `fleet.cattle.io/commit` (40 hex) and `fleet.cattle.io/repo-name`.
- A deployed object carries the annotation `objectset.rio.cattle.io/id`, for example `default-<bundle>-cattle-fleet-local-system`. The extension matches `default-<bundle>-` against the known Bundle names, longest first, and reads that Bundle's commit label. With no match it says "no synced commit found".
- `BundleDeployment.status.modifiedStatus[]` is `{apiVersion, kind, namespace, name, create?, delete?, exist?, missing?, patch?}`, omitted when empty (from the served CRD schema; no live instance was seen). `nonModified` is a boolean beside it.

## k3k tenants

- `Cluster.status`: `phase` (Ready), `policyName`, `conditions`. VirtualClusterPolicy has no status.
- A namespace binds to a VirtualClusterPolicy with the label `policy.k3k.io/policy-name`. The k3k policy controller then makes a ResourceQuota and a LimitRange in it carrying the same label, with `status.hard` and `status.used` on the quota.

## openreports (Kubewarden audit)

One `openreports.io/v1alpha1` Report per scanned resource, labelled `app.kubernetes.io/managed-by=kubewarden`, with `summary {pass, fail, warn, error, skip}` and `results[]`. A result names its policy as `kw.cap.<name>` or `kw.capg.<name>`.

## Other

- AIWorkload: `status.phase`, `status.deployedSource.version`.
- ClusterScan: `status.summary {total, pass, fail, warn, notApplicable, skip}`, `status.lastRunTimestamp`.

## Still open

- The rule-derived Steve ids above, until someone checks `/v1/schemas` as an admin.
- Whether a hand edit and Fleet's `correctDrift` revert reach the browser as two watch events, and whether Fleet writes `modifiedStatus` in between.
- `yarn dev` with shell 3.0.12 against Rancher 2.15.4 (shell 3.0.12-rc.7 in tree).
- The `objectset.rio.cattle.io/id` suffix was checked on one object only.

## Software Factory reads (0.4.0)

- Preview bundle: the page looks in `fleet-default` for a Bundle labelled `fleet.cattle.io/repo-name: factory-previews` named `factory-preview-<id>` or ending in `factory-previews-<id>`. A `name:` in the preview's `fleet.yaml` replaces the bundle name outright (Fleet v0.16.4 `internal/bundlereader/read.go`); without one, Fleet names the bundle after its GitRepo and path, with `/` turned into `-`. UNVERIFIED on a live cluster: no preview GitRepo existed when 0.4.0 shipped.
- Tenant: the k3k `Cluster` whose `metadata.name` equals the record's `tenant`, in any namespace.
