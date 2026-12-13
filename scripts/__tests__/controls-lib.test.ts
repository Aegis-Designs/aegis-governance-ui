/* eslint-disable @typescript-eslint/no-var-requires */
const lib = require('../controls-lib');

const MD = [
  '# Control matrix',
  '',
  '## The matrix',
  '',
  '| # | Risk (2026) | 2025 ID | NIST AI 600-1 / AI RMF | Control in this repo | Demo beat | Evidence | Gate |',
  '|---|---|---|---|---|---|---|---|',
  '| C01 | **LLM01:2026 Prompt Injection**; X01 Example Related Risk | LLM01:2025 | Example NIST | `example/gateway/example-guard.yaml` rule 1 (`Reject`, `x-example: one`); `example-waf.yaml` | 1 (and 1b) | `403` | T-ONE, T-TWO |',
  '| C07 | **LLM07:2026 Misinformation** | LLM09:2025 | Example NIST | **None in the cluster, by nature.** **Gap:** example gap text | 10 | n/a | n/a |',
  '| C12 | **Example platform control**; X03 | n/a | Example NIST | `tenants/*/{vcp,cluster}.yaml`, `apps/catalog/`. **Gap:** example gap (T-FOUR) | 2, 3 | example evidence | T-THREE, T-FOUR |',
  '',
  'after the table',
].join('\n');

const TREE = [
  'docs/control-matrix.md',
  'example/gateway/example-guard.yaml',
  'example/network/example-waf.yaml',
  'tenants/tenant-a/vcp.yaml',
  'tenants/tenant-a/cluster.yaml',
  'tenants/tenant-b/vcp.yaml',
  'apps/catalog/catalog.yaml',
];

const FILES: Record<string, string> = {
  'example/gateway/example-guard.yaml':    'apiVersion: agentgateway.dev/v1alpha1\nkind: AgentgatewayPolicy\nmetadata:\n  name: sample-guardrails\n  namespace: agentgateway-system\nspec: {}\n---\napiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: ignored\n',
  'example/network/example-waf.yaml':        'apiVersion: neuvector.com/v1\nkind: NvWafSecurityRule\nmetadata:\n  name: example-waf-rule\n',
  'tenants/tenant-a/vcp.yaml':          'apiVersion: k3k.io/v1beta1\nkind: VirtualClusterPolicy\nmetadata:\n  name: sample-tenant-a\n',
  'tenants/tenant-a/cluster.yaml':              'apiVersion: k3k.io/v1beta1\nkind: Cluster\nmetadata:\n  name: tenant-a\n  namespace: tenant-a-ns\n',
  'tenants/tenant-b/vcp.yaml':          'apiVersion: k3k.io/v1beta1\nkind: VirtualClusterPolicy\nmetadata:\n  name: sample-tenant-b\n',
};

const read = (p: string) => FILES[p] ?? null;

describe('controls generator', () => {
  const rows = lib.parseMatrix(MD).map((r: any) => lib.buildRow(r, TREE, read));

  it('reads every C-row of the matrix table and stops at the table end', () => {
    expect(rows.map((r: any) => r.id)).toEqual(['C01', 'C07', 'C12']);
  });

  it('splits the risk title from the related ids', () => {
    expect(rows[0].risk).toBe('LLM01:2026 Prompt Injection');
    expect(rows[0].related).toBe('X01 Example Related Risk');
    expect(rows[0].id2025).toBe('LLM01:2025');
  });

  it('keeps only path-like tokens and resolves a bare basename', () => {
    expect(rows[0].files.map((f: any) => f.path)).toEqual(['example/gateway/example-guard.yaml', 'example/network/example-waf.yaml']);
  });

  it('names only tracked kinds, from the YAML at the commit', () => {
    expect(rows[0].objects).toEqual([
      {
        type: 'agentgateway.dev.agentgatewaypolicy', kind: 'AgentgatewayPolicy', name: 'sample-guardrails', namespace: 'agentgateway-system', file: 'example/gateway/example-guard.yaml'
      },
      {
        type: 'neuvector.com.nvwafsecurityrule', kind: 'NvWafSecurityRule', name: 'example-waf-rule', namespace: null, file: 'example/network/example-waf.yaml'
      },
    ]);
  });

  it('expands braces and globs, and keeps directories', () => {
    const names = rows[2].objects.map((o: any) => `${ o.kind }:${ o.name }`).sort();

    expect(names).toEqual(['Cluster:tenant-a', 'VirtualClusterPolicy:sample-tenant-a', 'VirtualClusterPolicy:sample-tenant-b']);
    expect(rows[2].files.find((f: any) => f.kind === 'dir')).toMatchObject({ path: 'apps/catalog/', resolved: true });
  });

  it('flags "None in the cluster" and reads the gap text', () => {
    expect(rows[1].noClusterControl).toBe(true);
    expect(rows[1].objects).toEqual([]);
    expect(rows[1].gap).toBe('example gap text');
    expect(rows[2].gap).toBe('example gap (T-FOUR)');
  });

  it('splits gates, and n/a gives none', () => {
    expect(rows[0].gates).toEqual(['T-ONE', 'T-TWO']);
    expect(rows[1].gates).toEqual([]);
  });

  it('never carries a mode or status', () => {
    expect(JSON.stringify(rows)).not.toMatch(/"(mode|status|policymode)"/);
  });

  it('refuses a table whose columns moved', () => {
    expect(() => lib.parseMatrix(MD.replace('| Demo beat |', '| Beat |'))).toThrow(/unexpected columns/);
  });

  it('skips Helm templates and marks unknown paths unresolved', () => {
    expect(lib.objectsFromYaml('kind: {{ .Values.k }}', 'x.yaml')).toEqual({ objects: [], skipped: 'templated' });
    expect(lib.resolvePaths(['nope.yaml'], TREE)[0]).toMatchObject({ resolved: false });
  });

  it('expandBraces handles nesting order', () => {
    expect(lib.expandBraces('a/{b,c}/{d,e}.yaml')).toEqual(['a/b/d.yaml', 'a/b/e.yaml', 'a/c/d.yaml', 'a/c/e.yaml']);
  });
});

describe('sample map and the map parser', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { parseControls, SAMPLE_CONTROLS } = require('../../pkg/aegis-governance/utils/ledger');

  it('the bundled sample has the 16 rows C01 to C16 in order', () => {
    expect(SAMPLE_CONTROLS.rows.map((r: any) => r.id)).toEqual(Array.from({ length: 16 }, (_, i) => `C${ String(i + 1).padStart(2, '0') }`));
  });

  it('a generated document parses, as the extension will read it from the ConfigMap', () => {
    const rows = lib.parseMatrix(MD).map((r: any) => lib.buildRow(r, TREE, read));
    const doc = {
      generatedBy: 'test',
      source:      {
        repo: 'example/repo', path: 'docs/control-matrix.md', commit: 'a'.repeat(40), committedAt: '2026-01-01T00:00:00Z'
      },
      rows
    };

    expect(parseControls(JSON.stringify(doc))?.rows).toHaveLength(3);
  });

  it('anything else parses to null, so the Ledger shows nothing rather than a guess', () => {
    expect(parseControls('')).toBeNull();
    expect(parseControls('{not json')).toBeNull();
    expect(parseControls(JSON.stringify({ source: { commit: 'main' }, rows: [] }))).toBeNull();
    expect(parseControls(JSON.stringify({ source: { commit: 'a'.repeat(40) }, rows: [{ id: 'C01' }] }))).toBeNull();
  });
});

describe('gates and remediation (0.3.0)', () => {
  const GATES = [
    '## Example gates',
    '',
    '| Gate | Command | Pass when | Status |',
    '|---|---|---|---|',
    '| T-ONE First check | `kubectl get x -o yaml \\| grep -E \'a\\|b\'` | `ready`; label `pod-security.kubernetes.io/enforce=baseline` | open |',
    '| T-TWO / T-ALIAS Second check | Browser: open the page | It loads | passed |',
    '| T-BP-1 Range one | `one` | ok | open |',
    '| T-BP-2 Range two | `two` | ok | open |',
    '',
    'Not a table line',
  ].join('\n');

  it('reads every gate row with its command and pass condition, escaped pipes and aliases included', () => {
    const g = lib.parseGates(GATES);

    expect(Object.keys(g).sort()).toEqual(['T-ALIAS', 'T-BP-1', 'T-BP-2', 'T-ONE', 'T-TWO']);
    expect(g['T-ONE']).toEqual({
      title: 'First check', command: "kubectl get x -o yaml | grep -E 'a|b'", passWhen: 'ready; label pod-security.kubernetes.io/enforce=baseline', status: 'open', date: null
    });
    // "passed" with no date is not a recorded pass.
    expect(g['T-TWO']).toMatchObject({ status: 'unknown', date: null });
    expect(g['T-ONE'].prose).not.toMatch(/enforce/);
    expect(g['T-ALIAS']).toBe(g['T-TWO']);
    expect(lib.gateInfo(['T-BP-1 to 2', 'T-NOPE'], g)).toEqual({ 'T-BP-1': g['T-BP-1'], 'T-BP-2': g['T-BP-2'] });
  });

  it('reads the recorded result of a gate from its Status cell (0.5.0)', () => {
    const cases: [string, object][] = [
      ['**PASS, 2026-12-12** (CI, run 1, push to `main`)', { status: 'pass', date: '2026-12-12' }],
      ['passed 2026-12-08: four Ingresses', { status: 'pass', date: '2026-12-08' }],
      ['PASS 2026-12-08 for what it checks now', { status: 'pass', date: '2026-12-08' }],
      ['FAIL 2026-12-03: curl times out', { status: 'fail', date: '2026-12-03' }],
      ['failed 2026-12-03', { status: 'fail', date: '2026-12-03' }],
      ['open', { status: 'open', date: null }],
      ['**open**', { status: 'open', date: null }],
      // Anything else is not read as a pass: partial, superseded, half or waived results.
      ['partial 2026-12-08: curl times out', { status: 'unknown', date: null }],
      ['cluster half passed 2026-12-08', { status: 'unknown', date: null }],
      ['superseded: the old OS was wiped', { status: 'unknown', date: null }],
      ['ran with waivers, 2026-12-07', { status: 'unknown', date: null }],
      ['', { status: 'unknown', date: null }],
    ];

    cases.forEach(([cell, want]) => expect([cell, lib.gateStatus(cell)]).toEqual([cell, want]));
    expect(lib.gateStatus(undefined)).toEqual({ status: 'unknown', date: null });
  });

  it('carries the status and date into gateInfo, and keeps the shown text free of them', () => {
    const md = [
      '| Gate | Command | Pass when | Status |',
      '|---|---|---|---|',
      '| G-A Check A | `a` | ok | **PASS, 2026-12-12** (r620 `local`) |',
      '| G-B Check B | `b` | ok | FAIL 2026-12-01 |',
    ].join('\n');
    const info = lib.gateInfo(['G-A', 'G-B'], lib.parseGates(md));

    expect(info['G-A']).toEqual({
      title: 'Check A', command: 'a', passWhen: 'ok', status: 'pass', date: '2026-12-12'
    });
    expect(info['G-B']).toMatchObject({ status: 'fail', date: '2026-12-01' });
    expect(JSON.parse(JSON.stringify(info))['G-A'].status).toBe('pass');
  });

  const REM = (rows: string[]) => [
    MD,
    '',
    '## Remediation',
    '',
    '| # | Open item | Fix | Proof gate | Done when | Escalation |',
    '|---|---|---|---|---|---|',
    ...rows,
    '',
  ].join('\n');
  const gates = lib.parseGates(GATES);

  it('reads the Remediation table', () => {
    const r = lib.parseRemediation(REM([
      '| C01 | | PR | T-ONE | The `x` guard refuses y | - |',
      '| C07 | Profile still in Monitor | Needs triage | n/a | It is in Protect | neuvector-protect |',
    ]), gates, ['C01', 'C07']);

    expect(r.C01).toEqual({
      item: '', fix: 'pr', proof: ['T-ONE'], doneWhen: 'The x guard refuses y', escalation: null
    });
    expect(r.C07).toMatchObject({
      fix: 'escalate', escalation: 'neuvector-protect', proof: []
    });
  });

  it('is optional', () => {
    expect(lib.parseRemediation(MD, gates, ['C01'])).toEqual({});
  });

  it.each([
    ['| C99 | | PR | n/a | x | - |', /not a matrix row/],
    ['| C01 | | Maybe | n/a | x | - |', /fix must be/],
    ['| C01 | | PR | n/a | x | psa |', /go together/],
    ['| C01 | | Needs triage | n/a | x | - |', /go together/],
    ['| C01 | | Needs triage | n/a | x | moon |', /escalation must be/],
    ['| C01 | | PR | T-INVENTED | x | - |', /not in docs\/gates.md/],
  ])('refuses %s', (line, err) => {
    expect(() => lib.parseRemediation(REM([line]), gates, ['C01', 'C07'])).toThrow(err);
  });
});
