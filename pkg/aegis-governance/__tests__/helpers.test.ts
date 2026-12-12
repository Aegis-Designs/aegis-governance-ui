import { parseBudgets, parseGuards } from '../utils/budgets';
import { toYaml } from '../utils/yaml';
import { bundleFor, bundlesReady, commitFor, headerRepos } from '../utils/fleet';
import { fixtureModeRequested, FIXTURE_STORAGE_KEY } from '../utils/source';
import { KObj } from '../types';

describe('declared budgets', () => {
  // Same shape as the live tenant budget policy spec, fake numbers
  const spec = {
    traffic: {
      rateLimit: {
        conditional: [
          {
            condition: 'apiKey.tenant == "tenant-a"',
            policy:    {
              local: [{
                key: 'apiKey.tenant', requests: 30, burst: 5, unit: 'Minutes'
              }, {
                key: 'apiKey.tenant', tokens: 20000, unit: 'Hours'
              }]
            }
          },
          {
            condition: 'apiKey.tenant == "tenant-b"',
            policy:    {
              local: [{
                key: 'apiKey.tenant', requests: 10, unit: 'Minutes'
              }, {
                key: 'apiKey.tenant', tokens: 2000, unit: 'Hours'
              }]
            }
          },
          { policy: { local: [{ tokens: 500, unit: 'Hours' }] } },
        ]
      }
    }
  };

  it('reads each tenant, and the fallback with no condition', () => {
    expect(parseBudgets(spec)).toEqual([
      {
        tenant: 'tenant-a', condition: 'apiKey.tenant == "tenant-a"', requestsPerMinute: 30, burst: 5, tokensPerHour: 20000
      },
      {
        tenant: 'tenant-b', condition: 'apiKey.tenant == "tenant-b"', requestsPerMinute: 10, tokensPerHour: 2000
      },
      {
        tenant: '', condition: undefined, tokensPerHour: 500
      },
    ]);
  });

  it('converts units', () => {
    const rows = parseBudgets({ traffic: { rateLimit: { conditional: [{ policy: { local: [{ requests: 2, unit: 'Seconds' }, { tokens: 10, unit: 'Minutes' }] } }] } } });

    expect(rows[0]).toMatchObject({ requestsPerMinute: 120, tokensPerHour: 600 });
  });

  it('returns nothing for a spec with no rate limit', () => {
    expect(parseBudgets({})).toEqual([]);
    expect(parseBudgets(undefined)).toEqual([]);
  });
});

describe('guards', () => {
  it('reads x-guardrail, action, status and built-ins', () => {
    const spec = {
      backend: {
        ai: {
          promptGuard: {
            request: [
              { regex: { action: 'Reject', matches: ['a', 'b'] }, response: { statusCode: 403, headers: [{ name: 'x-guardrail', value: 'prompt-injection' }] } },
              { regex: { action: 'Mask', builtins: ['Email'] } },
            ]
          }
        }
      }
    };

    expect(parseGuards(spec)).toEqual([
      {
        guard: 'prompt-injection', action: 'Reject', statusCode: 403, builtins: [], patterns: 2
      },
      {
        guard: '', action: 'Mask', statusCode: undefined, builtins: ['Email'], patterns: 0
      },
    ]);
  });
});

describe('yaml printer', () => {
  it('prints nested maps and lists', () => {
    expect(toYaml({
      a: 1, b: [{ c: 'x', d: ['yes', 'true', 'z'] }], e: {}
    })).toBe([
      'spec:',
      '  a: 1',
      '  b:',
      '    - c: x',
      '      d:',
      '        - "yes"',
      '        - "true"',
      '        - z',
      '  e: {}',
      '',
    ].join('\n'));
  });

  it('quotes strings YAML would misread', () => {
    const out = toYaml({
      s: '123-45-6789', email: 'alice@example.com', colon: 'a: b', empty: ''
    });

    expect(out).toContain('s: "123-45-6789"');
    expect(out).toContain('email: alice@example.com');
    expect(out).toContain('colon: "a: b"');
    expect(out).toContain('empty: ""');
  });
});

describe('fleet commit', () => {
  const bundle = (name: string, commit?: string, repo = 'sample-platform'): KObj => ({
    metadata: {
      name, namespace: 'fleet-local', labels: { ...(commit ? { 'fleet.cattle.io/commit': commit } : {}), 'fleet.cattle.io/repo-name': repo }
    },
    status: { conditions: [{ type: 'Ready', status: 'True' }] },
  });
  const obj = (id?: string): KObj => ({ metadata: { name: 'x', annotations: id ? { 'objectset.rio.cattle.io/id': id } : {} } });

  it('takes the longest bundle name that matches the objectset id', () => {
    const b = bundleFor(obj('default-sample-backup-crd-cattle-fleet-local-system'), [bundle('sample-backup'), bundle('sample-backup-crd')]);

    expect(b?.metadata.name).toBe('sample-backup-crd');
  });

  it('reads the commit from the bundle label', () => {
    expect(commitFor(obj('default-sample-admission-cattle-fleet-local-system'), [bundle('sample-admission', 'c'.repeat(40))], []))
      .toEqual({
        via: 'bundle', bundle: 'sample-admission', repo: 'sample-platform', commit: 'c'.repeat(40)
      });
  });

  it('falls back to the GitRepo, and says so', () => {
    const repo: KObj = { metadata: { name: 'sample-platform', namespace: 'fleet-local' }, status: { commit: 'd'.repeat(40) } };

    expect(commitFor(obj('default-sample-admission-x'), [bundle('sample-admission')], [repo]))
      .toEqual({
        via: 'gitrepo', repo: 'sample-platform', commit: 'd'.repeat(40)
      });
  });

  it('finds nothing for an object Fleet did not deploy', () => {
    expect(commitFor(obj(), [bundle('a', 'e'.repeat(40))], [])).toEqual({ via: 'none' });
  });

  it('counts Ready bundles in fleet-local only; no condition is not Ready', () => {
    const noCond: KObj = { metadata: { name: 'n', namespace: 'fleet-local' } };
    const other: KObj = { ...bundle('o'), metadata: { ...bundle('o').metadata, namespace: 'fleet-default' } };

    expect(bundlesReady([bundle('a'), noCond, other])).toEqual({ ready: 1, total: 2 });
  });

  it('header repos list every fleet-local GitRepo by name, with commit and Ready', () => {
    const repo = (name: string, ns: string, ready?: string): KObj => ({ metadata: { name, namespace: ns }, status: { commit: 'f'.repeat(40), conditions: ready ? [{ type: 'Ready', status: ready }] : [] } });

    expect(headerRepos([repo('zeta', 'fleet-local', 'True'), repo('alpha', 'fleet-local'), repo('other', 'fleet-default', 'True')])).toEqual([
      {
        name: 'alpha', commit: 'f'.repeat(40), ready: undefined
      },
      {
        name: 'zeta', commit: 'f'.repeat(40), ready: true
      },
    ]);
  });
});

describe('fixture mode switch', () => {
  const win = (search: string, stored?: string) => {
    const store: Record<string, string> = stored ? { [FIXTURE_STORAGE_KEY]: stored } : {};

    return {
      location:     { search },
      localStorage: {
        getItem:    (k: string) => store[k] ?? null,
        setItem:    (k: string, v: string) => {
          store[k] = v;
        },
        removeItem: (k: string) => {
          delete store[k];
        },
      },
      store,
    };
  };

  it('turns on with ?aegis-fixtures=1 and remembers it', () => {
    const w = win('?aegis-fixtures=1');

    expect(fixtureModeRequested(w)).toBe(true);
    expect(w.store[FIXTURE_STORAGE_KEY]).toBe('1');
  });

  it('turns off with ?aegis-fixtures=0', () => {
    const w = win('?aegis-fixtures=0', '1');

    expect(fixtureModeRequested(w)).toBe(false);
    expect(w.store[FIXTURE_STORAGE_KEY]).toBeUndefined();
  });

  it('is off by default', () => {
    expect(fixtureModeRequested(win(''))).toBe(false);
    expect(fixtureModeRequested(undefined)).toBe(false);
  });
});
