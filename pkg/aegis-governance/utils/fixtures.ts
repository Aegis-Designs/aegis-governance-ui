/**
 * Fixture mode: fake objects for every type the extension reads, built from
 * controls.json so the two never drift apart. Data tier T2: every SHA, UID and
 * value here is made up. Status shapes follow docs/object-shapes.md.
 *
 * Deliberate variety, so a screen share shows every tone:
 * - the three *-audit policies are monitor (blue)
 * - nv.sample-left-out.sample-tools is left out (grey, missing)
 * - sample-tracing has status behind spec (amber)
 * - GitRepo sample-observability is not Ready (amber)
 * - sample-tenant-b sits near its CPU limit (amber)
 */
import { SAMPLE_CONTROLS } from './ledger';
import {
  ControlsDoc, FACTORY, FLEET_LOCAL, KObj, TYPES
} from '../types';

export const FIXTURE_COMMIT = 'f1c7f1c7f1c7f1c7f1c7f1c7f1c7f1c7f1c7f1c7';
export const FIXTURE_COMMIT_OLD = '0ddba11d0ddba11d0ddba11d0ddba11d0ddba11d';
export const FIXTURE_AGENT_NS = 'cattle-fleet-local-system';

export const SAMPLE_GUARDRAILS = 'sample-guardrails';
export const SAMPLE_BUDGETS = 'sample-budgets';
const SAMPLE_TRACING = 'sample-tracing';
const MONITOR = new Set(['sample-blueprint-writers-audit', 'sample-non-root-audit', 'sample-readonly-rootfs-audit']);
const LEFT_OUT = new Set(['nv.sample-left-out.sample-tools']);

let uidSeq = 0;

function uid(): string {
  uidSeq++;

  return `fixture-${ String(uidSeq).padStart(4, '0') }-0000-4000-8000-000000000000`;
}

function bundleOf(file: string): string {
  if (file.startsWith('policies/admission/')) {
    return 'sample-admission';
  }
  if (file.startsWith('policies/gateway/')) {
    return 'sample-gateway';
  }
  if (file.startsWith('policies/network/')) {
    return 'sample-network';
  }
  const tenant = file.match(/^tenants\/([^/]+)\//);

  if (tenant) {
    return `sample-tenants-${ tenant[1] }`;
  }
  if (file.startsWith('compliance/')) {
    return 'sample-compliance';
  }

  return 'sample-misc';
}

function meta(name: string, namespace: string | null, generation: number, file?: string): KObj['metadata'] {
  return {
    name,
    ...(namespace ? { namespace } : {}),
    uid:             uid(),
    generation,
    resourceVersion: String(1000 + uidSeq),
    labels:          { 'app.kubernetes.io/part-of': 'sample-governance' },
    annotations:     file ? { 'objectset.rio.cattle.io/id': `default-${ bundleOf(file) }-${ FIXTURE_AGENT_NS }` } : {},
  };
}

function ok(type: string): any {
  return {
    type, status: 'True', reason: type, message: 'fixture'
  };
}

function kubewarden(name: string, file: string): KObj {
  const mode = MONITOR.has(name) ? 'monitor' : 'protect';

  return {
    metadata: meta(name, null, 1, file),
    spec:     {
      mode, module: 'registry.example.com/fixture/policy:v0.0.0', rules: [{ operations: ['CREATE'] }]
    },
    status: {
      mode, policyStatus: 'active', conditions: [ok('PolicyActive'), ok('PolicyUniquelyReachable'), ok('PolicyServerConfigurationUpToDate')]
    },
  };
}

function guardrailsSpec(): any {
  return {
    targetRefs: [{
      group: 'gateway.networking.k8s.io', kind: 'HTTPRoute', name: 'llm'
    }],
    backend: {
      ai: {
        promptGuard: {
          request: [
            {
              regex:    { action: 'Reject', matches: ['(?i)ignore (all )?previous instructions'] },
              response: {
                statusCode: 403, message: 'Blocked by fixture policy.', headers: [{ name: 'x-guardrail', value: 'prompt-injection' }]
              }
            },
            {
              regex:    { action: 'Reject', matches: ['(?i)keylogger'] },
              response: {
                statusCode: 403, message: 'Blocked by fixture policy.', headers: [{ name: 'x-guardrail', value: 'blocked-topic' }]
              }
            },
            {
              regex:    { action: 'Reject', builtins: ['Ssn', 'CreditCard'] },
              response: {
                statusCode: 403, message: 'Blocked by fixture policy.', headers: [{ name: 'x-guardrail', value: 'pii' }]
              }
            },
            { regex: { action: 'Mask', builtins: ['Email', 'PhoneNumber'] } },
          ],
          response: [
            {
              regex:    { action: 'Reject', builtins: ['Ssn', 'CreditCard'] },
              response: { statusCode: 403, headers: [{ name: 'x-guardrail', value: 'pii-response' }] }
            },
          ],
        },
      },
    },
  };
}

function budgetsSpec(): any {
  const tenant = (t: string, requests: number, tokens: number, burst?: number) => ({
    condition: `apiKey.tenant == "${ t }"`,
    policy:    {
      local: [
        {
          key: 'apiKey.tenant', requests, unit: 'Minutes', ...(burst ? { burst } : {})
        },
        {
          key: 'apiKey.tenant', tokens, unit: 'Hours'
        },
      ]
    },
  });

  return {
    targetRefs: [{
      group: 'gateway.networking.k8s.io', kind: 'Gateway', name: 'agentgateway-proxy'
    }],
    traffic: {
      apiKeyAuthentication: { mode: 'Strict', secretRef: { name: 'fixture-keys' } },
      rateLimit:            {
        conditional: [
          tenant('chat-ui', 60, 50000, 10),
          tenant('tenant-a', 30, 20000, 5),
          tenant('tenant-b', 10, 2000),
          tenant('coding-agent', 120, 2000000, 30),
          { policy: { local: [{ tokens: 500, unit: 'Hours' }] } },
        ],
      },
    },
  };
}

function agentgateway(name: string, namespace: string, file: string): KObj {
  const generation = name === SAMPLE_TRACING ? 3 : 2;
  const observed = name === SAMPLE_TRACING ? 2 : generation;
  let spec: any = {
    targetRefs: [{
      group: 'gateway.networking.k8s.io', kind: 'Gateway', name: 'agentgateway-proxy'
    }]
  };

  if (name === SAMPLE_GUARDRAILS) {
    spec = guardrailsSpec();
  } else if (name === SAMPLE_BUDGETS) {
    spec = budgetsSpec();
  }

  return {
    metadata: meta(name, namespace, generation, file),
    spec,
    status:   {
      ancestors: [{
        ancestorRef: {
          group: 'gateway.networking.k8s.io', kind: 'Gateway', name: 'agentgateway-proxy', namespace
        },
        controllerName: 'agentgateway.dev/agentgateway',
        conditions:     [
          { ...ok('Accepted'), observedGeneration: observed },
          { ...ok('Attached'), observedGeneration: observed },
        ],
      }],
    },
  };
}

function declared(name: string, namespace: string | null, file: string, type: string): KObj {
  const spec: any = { fixture: true };

  if (type === TYPES.NV_RULE) {
    spec.target = { policymode: name.includes('ollama') || name.includes('probe') ? 'Protect' : 'Monitor', selector: { name } };
  }
  if (type === TYPES.K3K_VCP) {
    spec.quota = { hard: { 'requests.cpu': '4', 'requests.memory': '8Gi' } };
  }

  return { metadata: meta(name, namespace, 1, file), spec };
}

function gitRepo(name: string, namespace: string, ready = true): KObj {
  return {
    metadata: meta(name, namespace, 1),
    spec:     { repo: 'https://example.com/fixture.git', branch: 'main' },
    status:   {
      commit:     FIXTURE_COMMIT,
      conditions: [{ type: 'Ready', status: ready ? 'True' : 'False' }],
      summary:    { desiredReady: 4, ready: ready ? 4 : 2 },
    },
  };
}

function bundle(name: string, repo: string, ready = true): KObj {
  return {
    metadata: {
      ...meta(name, FLEET_LOCAL, 1),
      labels: { 'fleet.cattle.io/commit': FIXTURE_COMMIT, 'fleet.cattle.io/repo-name': repo },
    },
    spec:   {},
    status: { conditions: [{ type: 'Ready', status: ready ? 'True' : 'False' }] },
  };
}

/** Build the full fixture set. Returns a fresh copy each call. */
export function buildFixtures(doc: ControlsDoc = SAMPLE_CONTROLS): Record<string, KObj[]> {
  uidSeq = 0;
  const out: Record<string, KObj[]> = {};
  const add = (type: string, o: KObj) => {
    (out[type] = out[type] || []).push(o);
  };
  const seen = new Set<string>();

  for (const row of doc.rows) {
    for (const ref of row.objects) {
      const key = `${ ref.type }/${ ref.namespace }/${ ref.name }`;

      if (seen.has(key) || LEFT_OUT.has(ref.name)) {
        continue;
      }
      seen.add(key);
      switch (ref.type) {
      case TYPES.CAP:
      case TYPES.CAPG:
        add(ref.type, kubewarden(ref.name, ref.file));
        break;
      case TYPES.AGPOL:
        add(ref.type, agentgateway(ref.name, ref.namespace || 'agentgateway-system', ref.file));
        break;
      case TYPES.K3K_CLUSTER:
        add(ref.type, {
          metadata: meta(ref.name, ref.namespace, 1, ref.file), spec: { mode: ref.name === 'sandbox' ? 'virtual' : 'shared' }, status: { phase: 'Ready', policyName: `sample-${ ref.name }` }
        });
        break;
      case TYPES.AIWORKLOAD:
        add(ref.type, {
          metadata: meta(ref.name, ref.namespace, 1, ref.file), spec: {}, status: { phase: 'Running', deployedSource: { version: '0.0.0-fixture' } }
        });
        break;
      case TYPES.CLUSTER_SCAN:
        add(ref.type, {
          metadata: meta(ref.name, null, 1, ref.file),
          spec:     {},
          status:   {
            summary: {
              total: 100, pass: 70, fail: 0, warn: 25, notApplicable: 5, skip: 0
            },
            lastRunTimestamp: '2026-01-01T00:00:00Z'
          },
        });
        break;
      case TYPES.GIT_REPO:
        add(ref.type, gitRepo(ref.name, ref.namespace || FLEET_LOCAL, ref.name !== 'sample-observability'));
        break;
      default:
        add(ref.type, declared(ref.name, ref.namespace, ref.file, ref.type));
      }
    }
  }

  for (const [name, repo] of [
    ['sample-admission', 'sample-platform'], ['sample-gateway', 'sample-platform'], ['sample-network', 'sample-platform'],
    ['sample-compliance', 'sample-platform'], ['sample-tenants-tenant-a', 'sample-tenants'], ['sample-tenants-tenant-b', 'sample-tenants'],
    ['sample-tenants-sandbox', 'sample-tenants'], ['sample-observability-server', 'sample-observability'],
  ]) {
    add(TYPES.BUNDLE, bundle(name, repo, name !== 'sample-observability-server'));
  }
  out[TYPES.BUNDLE_DEPLOY] = [];
  addTenants(add);
  out[TYPES.REPORT] = fixtureReports();
  addFactory(add);

  return out;
}

/**
 * The Factory page's live side in fixture mode (0.4.0), in the downstream
 * workspace, so the Ledger's fleet-local header and counts do not change:
 * - GitRepo factory-previews and a downstream GitRepo sample-tenant-apps
 * - preview bundles for sample changes demo-104 (Ready, so its card sits in
 *   Secure), demo-105 (not Ready, Test) and demo-107 (released but not torn
 *   down yet, Release). demo-108 has none, so it sits in Operate.
 */
function addFactory(add: (type: string, o: KObj) => void): void {
  add(TYPES.GIT_REPO, gitRepo(FACTORY.previewRepo, FACTORY.workspace));
  add(TYPES.GIT_REPO, gitRepo('sample-tenant-apps', FACTORY.workspace));
  for (const [id, ready] of [['demo-104', true], ['demo-105', false], ['demo-107', true]] as [string, boolean][]) {
    // demo-105 sets `name:` in its fleet.yaml, the others take Fleet's generated name.
    const name = id === 'demo-105' ? `${ FACTORY.previewBundlePrefix }${ id }` : `${ FACTORY.previewRepo }-factory-previews-${ id }`;
    const b = bundle(name, FACTORY.previewRepo, ready);

    b.metadata.namespace = FACTORY.workspace;
    add(TYPES.BUNDLE, b);
  }
}

/**
 * Tenant namespaces, quotas and LimitRanges, shaped like the k3k policy
 * controller's. sample-tenant-b sits near its CPU limit, so one quota chip
 * reads amber.
 */
function addTenants(add: (type: string, o: KObj) => void): void {
  const tenants: [string, string, string, string, string, string][] = [
    // namespace, policy, used cpu, hard cpu, used mem, hard mem
    ['sample-tenant-a-ns', 'sample-tenant-a', '1200m', '4', '2Gi', '8Gi'],
    ['sample-tenant-b-ns', 'sample-tenant-b', '7500m', '8', '6Gi', '16Gi'],
    ['sample-sandbox-ns', 'sample-sandbox', '1', '4', '1Gi', '6Gi'],
  ];

  for (const [ns, policy, uc, hc, um, hm] of tenants) {
    const labels = { 'policy.k3k.io/policy-name': policy };

    add(TYPES.NAMESPACE, { metadata: { ...meta(ns, null, 0), labels } });
    add(TYPES.RESOURCE_QUOTA, {
      metadata: { ...meta(`k3k-${ policy }`, ns, 0), labels: { ...labels, 'app.kubernetes.io/managed-by': 'k3k-policy-controller' } },
      spec:     {
        hard: {
          'requests.cpu': hc, 'requests.memory': hm, pods: '40'
        }
      },
      status:   {
        hard: {
          'requests.cpu': hc, 'requests.memory': hm, pods: '40'
        },
        used: {
          'requests.cpu': uc, 'requests.memory': um, pods: '5'
        }
      },
    });
    add(TYPES.LIMIT_RANGE, {
      metadata: { ...meta(`k3k-${ policy }`, ns, 0), labels },
      spec:     { limits: [{ type: 'Container', max: { cpu: '2', memory: '4Gi' } }] },
    });
  }
}

/** Fake audit reports in the openreports shape. Names are made up. */
function fixtureReports(): KObj[] {
  const report = (ns: string, name: string, results: [string, string][]): KObj => {
    const summary: any = {
      pass: 0, fail: 0, warn: 0, error: 0, skip: 0
    };

    results.forEach(([, r]) => summary[r]++);

    return {
      metadata: { ...meta(`fixture-report-${ name }`, ns, 0), labels: { 'app.kubernetes.io/managed-by': 'kubewarden' } },
      scope:    {
        kind: 'Pod', name, namespace: ns
      },
      summary,
      results: results.map(([policy, result]) => ({ policy, result })),
    } as KObj;
  };

  return [
    report('sample-chat', 'fixture-chat-0', [['kw.cap.sample-trusted-registries', 'pass'], ['kw.cap.sample-non-root-audit', 'fail'], ['kw.cap.sample-readonly-rootfs-audit', 'fail'], ['kw.capg.sample-baseline', 'pass']]),
    report('sample-tenant-a-ns', 'fixture-server-0', [['kw.cap.sample-trusted-registries', 'fail'], ['kw.cap.sample-no-privileged', 'pass']]),
  ];
}

/** A plausible hand edit of the sample guardrails policy: one request guard switched to Audit. */
export function editedGuardrails(obj: KObj): KObj {
  const copy: KObj = JSON.parse(JSON.stringify(obj));
  const req = copy.spec?.backend?.ai?.promptGuard?.request;

  if (Array.isArray(req) && req[1]?.regex) {
    req[1].regex.action = 'Audit';
  }
  copy.metadata.generation = (copy.metadata.generation || 1) + 1;
  copy.metadata.resourceVersion = String(Number(copy.metadata.resourceVersion || 0) + 1);

  return copy;
}
