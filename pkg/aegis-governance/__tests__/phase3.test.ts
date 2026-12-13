import { mount } from '@vue/test-utils';
import { formatQuantity, parseQuantity } from '../utils/quantity';
import { bindingChip, bindingsFor, quotaLines } from '../utils/tenants';
import { auditByPolicy, auditTotals, parsePolicy } from '../utils/audit';
import { SAMPLE_CONTROLS, resolveRow } from '../utils/ledger';
import { buildFixtures } from '../utils/fixtures';
import ControlPeek from '../components/ControlPeek.vue';
import { KObj, TYPES } from '../types';

const L = 'policy.k3k.io/policy-name';

describe('quantities', () => {
  it.each([
    ['1510m', 1.51], ['4', 4], ['8Gi', 8 * 2 ** 30], ['2662Mi', 2662 * 2 ** 20], ['500M', 5e8], ['0', 0],
  ])('parses %s', (q, n) => expect(parseQuantity(q)).toBeCloseTo(n as number));

  it('rejects garbage', () => {
    expect(parseQuantity('lots')).toBeUndefined();
    expect(parseQuantity(undefined)).toBeUndefined();
  });

  it('formats cores, Gi and counts', () => {
    expect(formatQuantity('requests.cpu', 1.51)).toBe('1.51');
    expect(formatQuantity('requests.memory', 8 * 2 ** 30)).toBe('8Gi');
    expect(formatQuantity('pods', 7)).toBe('7');
  });
});

// Same shape as quota k3k-sample-tenant-a; numbers are fake
const ns = (name: string, policy?: string): KObj => ({ metadata: { name, labels: policy ? { [L]: policy } : {} } });
const quota = (n: string, policy: string, used: string, hard: string): KObj => ({
  metadata: {
    name: `k3k-${ policy }`, namespace: n, labels: { [L]: policy }
  },
  status: { hard: { 'requests.cpu': hard, pods: '40' }, used: { 'requests.cpu': used, pods: '3' } },
});

describe('tenant bindings', () => {
  it('finds namespaces by label, with their quota, LimitRange and cluster', () => {
    const lists = {
      namespaces:  [ns('tenant-a-ns', 'sample-tenant-a'), ns('other')],
      quotas:      [quota('tenant-a-ns', 'sample-tenant-a', '1', '4')],
      limitRanges: [{ metadata: { name: 'lr', namespace: 'tenant-a-ns' }, spec: { limits: [{ type: 'Container', max: { cpu: '2', memory: '4Gi' } }] } }],
      clusters:    [{ metadata: { name: 'tenant-a', namespace: 'tenant-a-ns' }, status: { policyName: 'sample-tenant-a' } }],
    };
    const [b] = bindingsFor('sample-tenant-a', lists);

    expect(b.namespace).toBe('tenant-a-ns');
    expect(b.mismatch).toBe(false);
    expect(b.maxPerContainer).toEqual({ cpu: '2', memory: '4Gi' });
    expect(bindingChip(b, true)).toMatchObject({ tone: 'info', text: 'quota 1/4 CPU' });
    expect(bindingsFor('nobody', lists)).toEqual([]);
  });

  it('reads amber at 90% of a hard limit', () => {
    const [b] = bindingsFor('p', {
      namespaces: [ns('n', 'p')], quotas: [quota('n', 'p', '3600m', '4')], limitRanges: [], clusters: []
    });

    expect(bindingChip(b, true).tone).toBe('warn');
  });

  it('reads amber when the label and the k3k cluster disagree', () => {
    const [b] = bindingsFor('sample-tenant-b', {
      namespaces: [ns('tenant-a-ns', 'sample-tenant-b')], quotas: [quota('tenant-a-ns', 'sample-tenant-b', '1', '8')], limitRanges: [], clusters: [{ metadata: { name: 'tenant-a', namespace: 'tenant-a-ns' }, status: { policyName: 'sample-tenant-a' } }],
    });

    expect(bindingChip(b, true)).toMatchObject({ tone: 'warn', text: 'label and k3k disagree (k3k applied sample-tenant-a)' });
  });

  it('is grey with no quota, or when the lists did not load', () => {
    const [b] = bindingsFor('p', {
      namespaces: [ns('n', 'p')], quotas: [], limitRanges: [], clusters: []
    });

    expect(bindingChip(b, true).tone).toBe('none');
    expect(bindingChip(b, false).tone).toBe('none');
  });

  it('a hard limit of 0 (no GPUs) is not "near full"', () => {
    const q: KObj = {
      metadata: {
        name: 'q', namespace: 'n', labels: { [L]: 'p' }
      },
      status: { hard: { 'requests.cpu': '4', 'requests.nvidia.com/gpu': '0' }, used: { 'requests.cpu': '1', 'requests.nvidia.com/gpu': '0' } }
    };

    expect(quotaLines(q).find((l) => l.resource === 'requests.nvidia.com/gpu')?.hardText).toBe('0');
    const [b] = bindingsFor('p', {
      namespaces: [ns('n', 'p')], quotas: [q], limitRanges: [], clusters: []
    });

    expect(bindingChip(b, true).tone).toBe('info');
  });
});

describe('audit', () => {
  const rep = (namespace: string, results: [string, string][], managed = 'kubewarden'): KObj => ({
    metadata: {
      name: 'r', namespace, labels: { 'app.kubernetes.io/managed-by': managed }
    },
    summary:  { pass: results.filter((r) => r[1] === 'pass').length, fail: results.filter((r) => r[1] === 'fail').length },
    results:  results.map(([policy, result]) => ({ policy, result })),
  } as KObj);

  it('parses kw.cap and kw.capg policy names', () => {
    expect(parsePolicy('kw.cap.sample-signed-images')).toEqual({ type: TYPES.CAP, name: 'sample-signed-images' });
    expect(parsePolicy('kw.capg.sample-baseline')).toEqual({ type: TYPES.CAPG, name: 'sample-baseline' });
    expect(parsePolicy('kw.ap.ns.x')).toBeUndefined();
  });

  it('counts per policy, lists fail namespaces, ignores other managers', () => {
    const a = auditByPolicy([
      rep('sample-chat', [['kw.cap.sample-signed-images', 'pass'], ['kw.cap.sample-non-root-audit', 'fail']]),
      rep('tenant-a-ns', [['kw.cap.sample-non-root-audit', 'fail']]),
      rep('x', [['kw.cap.sample-signed-images', 'fail']], 'someone-else'),
    ]);

    expect(a[`${ TYPES.CAP }/sample-non-root-audit`]).toMatchObject({
      fail: 2, pass: 0, failNamespaces: ['sample-chat', 'tenant-a-ns']
    });
    expect(a[`${ TYPES.CAP }/sample-signed-images`]).toMatchObject({ pass: 1, fail: 0 });
    expect(auditTotals([rep('a', [['kw.cap.x', 'fail']]), rep('b', [['kw.cap.x', 'pass']])])).toMatchObject({
      reports: 2, namespaces: 2, fail: 1, pass: 1
    });
  });
});

describe('rows with tenant and audit detail', () => {
  const fx = buildFixtures();
  const list = (t: string) => fx[t] || [];
  const ready = () => 'ready' as const;

  it('C06 and C12 gain one quota chip per tenant namespace', () => {
    const c12 = resolveRow(SAMPLE_CONTROLS.rows.find((r) => r.id === 'C12')!, list, ready);
    const quotas = c12.objects.filter((o) => o.derived);

    expect(quotas.map((o) => o.ref.namespace).sort()).toEqual(['sample-sandbox-ns', 'sample-tenant-a-ns', 'sample-tenant-b-ns']);
    expect(quotas.find((o) => o.ref.namespace === 'sample-tenant-b-ns')?.chip.tone).toBe('warn');
    expect(c12.tone).toBe('warn');
  });

  it('a row with a VirtualClusterPolicy goes grey when quotas cannot be read', () => {
    const c06 = resolveRow(SAMPLE_CONTROLS.rows.find((r) => r.id === 'C06')!, list, (t) => (t === TYPES.RESOURCE_QUOTA ? 'missing' : 'ready'));

    expect(c06.tone).toBe('none');
  });

  it('audit counts are facts on Kubewarden chips and never change their tone', () => {
    const c13 = resolveRow(SAMPLE_CONTROLS.rows.find((r) => r.id === 'C13')!, list, ready);
    const o = c13.objects.find((x) => x.ref.name === 'sample-non-root-audit')!;

    expect(o.chip.facts.find((f) => f.label === 'audit (openreports)')?.value).toBe('1 fail, 0 pass');
    expect(o.chip.tone).toBe('info');
  });

  it('the peek shows the tenant quotas and the audit counts', () => {
    const store = {
      getters: {}, dispatch: jest.fn(), commit: jest.fn()
    };
    const w = mount(ControlPeek, {
      props:  {
        resolved: resolveRow(SAMPLE_CONTROLS.rows.find((r) => r.id === 'C06')!, list, ready), pos: 1, total: 16, doc: SAMPLE_CONTROLS, audit: auditByPolicy(list(TYPES.REPORT))
      },
      global: { mocks: { $store: store }, stubs: { 'router-link': { template: '<a><slot /></a>' } } },
    });

    expect(w.findAll('[data-testid="ag-tenant"]')).toHaveLength(3);
    expect(w.find('[data-testid="ag-sec-audit"]').text()).toContain('sample-no-gpu');
  });
});

describe('tenant edge cases', () => {
  const fx = buildFixtures();
  const list = (t: string) => fx[t] || [];
  const c12 = SAMPLE_CONTROLS.rows.find((r) => r.id === 'C12')!;

  it('a policy no namespace is bound to adds a grey chip, so its row cannot read green', () => {
    const unlabelled = (t: string) => (t === TYPES.NAMESPACE ? list(t).filter((n) => n.metadata.name !== 'sample-tenant-a-ns') : list(t));
    const row = resolveRow(c12, unlabelled, () => 'ready');
    const u = row.objects.find((o) => o.unbound === 'sample-tenant-a');

    expect(u?.chip).toMatchObject({ tone: 'none', text: 'no namespace bound' });
    expect(row.tone).toBe('none');
  });

  it('the k3k Cluster list is required: unread, the tenant chips are grey, not a clean blue', () => {
    const row = resolveRow(c12, list, (t) => (t === TYPES.K3K_CLUSTER ? 'loading' : 'ready'));
    const p = row.objects.filter((o) => o.notRead);

    expect(p.length).toBeGreaterThan(0);
    expect(p[0].chip.text).toBe('not read yet');
  });

  it('a quota with no status yet is grey; a missing used value is not shown as 0', () => {
    const q: KObj = {
      metadata: {
        name: 'q', namespace: 'n', labels: { [L]: 'p' }
      },
      spec: { hard: { 'requests.cpu': '4' } }
    };
    const [b] = bindingsFor('p', {
      namespaces: [ns('n', 'p')], quotas: [q], limitRanges: [], clusters: []
    });

    expect(bindingChip(b, true).tone).toBe('none');
    const partial: KObj = { ...q, status: { hard: { 'requests.cpu': '4', pods: '40' }, used: { 'requests.cpu': '1' } } };

    expect(quotaLines(partial).find((l) => l.resource === 'pods')?.usedText).toBe('-');
  });

  it('anything used against a hard limit of 0 reads amber', () => {
    const q: KObj = {
      metadata: {
        name: 'q', namespace: 'n', labels: { [L]: 'p' }
      },
      status: { hard: { 'requests.cpu': '4', 'requests.nvidia.com/gpu': '0' }, used: { 'requests.cpu': '1', 'requests.nvidia.com/gpu': '1' } }
    };
    const [b] = bindingsFor('p', {
      namespaces: [ns('n', 'p')], quotas: [q], limitRanges: [], clusters: []
    });

    expect(bindingChip(b, true).tone).toBe('warn');
  });

  it('the peek says the lists were not read, instead of claiming no namespace is bound', () => {
    const store = {
      getters: {}, dispatch: jest.fn(), commit: jest.fn()
    };
    const w = mount(ControlPeek, {
      props:  {
        resolved: resolveRow(c12, list, (t) => (t === TYPES.NAMESPACE ? 'error' : 'ready')), pos: 1, total: 16, doc: SAMPLE_CONTROLS
      },
      global: { mocks: { $store: store }, stubs: { 'router-link': { template: '<a><slot /></a>' } } },
    });
    const budgets = w.find('[data-testid="ag-sec-budgets"]');

    expect(budgets.find('[data-testid="ag-empty"]').text()).toContain('could not be read');
    expect(budgets.text()).not.toContain('no namespace carries its policy label');
  });
});
