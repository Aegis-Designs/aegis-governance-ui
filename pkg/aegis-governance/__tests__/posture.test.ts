import {
  arcPath, barFraction, byLayer, filtersFromQuery, filtersToQuery, groupOf, isFiltered, layerMatrix, layerOf,
  matches, mixOf, mixSegments, neighbours, NO_FILTERS, riskParts, ringSegments
} from '../utils/posture';
import { SAMPLE_CONTROLS, resolveAll } from '../utils/ledger';
import { aegisState, mutations } from '../store/aegis';
import { TYPES } from '../types';

function fixtureRows() {
  const state = aegisState();

  mutations.setFixtureMode(state, true);

  return resolveAll(SAMPLE_CONTROLS, (t) => state.fixtures[t] || [], () => 'ready');
}

describe('posture ring geometry', () => {
  it('draws 16 segments clockwise from twelve o\'clock with a gap between each', () => {
    const s = ringSegments(16, 240, 30, 3);

    expect(s).toHaveLength(16);
    expect(s[0].a0).toBeCloseTo(1.5);
    expect(s[0].a1).toBeCloseTo(22.5 - 1.5);
    expect(s[15].a1).toBeCloseTo(360 - 1.5);
    // The first segment's label sits up and to the right of centre.
    expect(s[0].label.y).toBeLessThan(120);
    expect(s[0].label.x).toBeGreaterThan(120);
  });

  it('gives a closed annular path', () => {
    const d = arcPath(100, 100, 80, 50, 0, 90);

    expect(d.startsWith('M 100 20')).toBe(true);
    expect(d).toContain('A 80 80 0 0 1 180 100');
    expect(d.endsWith('Z')).toBe(true);
  });

  it('draws nothing for no rows', () => {
    expect(ringSegments(0)).toEqual([]);
  });
});

describe('row chip mix', () => {
  it('counts chips per tone and lays them out in tone order', () => {
    const m = mixOf([{ chip: { tone: 'info' } }, { chip: { tone: 'ok' } }, { chip: { tone: 'info' } }] as any);

    expect(m).toEqual({
      ok: 1, info: 2, warn: 0, error: 0, none: 0
    });
    const segs = mixSegments(m);

    expect(segs.map((s) => s.tone)).toEqual(['ok', 'info']);
    expect(segs[1].x).toBeCloseTo(1 / 3);
    expect(segs.reduce((a, s) => a + s.w, 0)).toBeCloseTo(1);
  });
});

describe('layers', () => {
  it('maps every type the map names to a layer', () => {
    expect(layerOf(TYPES.AGPOL)).toBe('agentgateway');
    expect(layerOf(TYPES.CAPG)).toBe('kubewarden');
    expect(layerOf(TYPES.NV_GROUP)).toBe('neuvector');
    expect(layerOf(TYPES.RESOURCE_QUOTA)).toBe('k3k');
    expect(layerOf(TYPES.GIT_REPO)).toBe('fleet');
    expect(layerOf(TYPES.CLUSTER_SCAN)).toBe('cis');
    expect(layerOf(TYPES.AIWORKLOAD)).toBe('other');
  });

  it('groups a row by layer and totals the matrix columns', () => {
    const rows = fixtureRows();
    const c06 = rows.find((r) => r.row.id === 'C06')!;

    expect(byLayer(c06.objects).map((g) => g.layer)).toEqual(['agentgateway', 'kubewarden', 'k3k']);
    const m = layerMatrix(rows);

    expect(m.rows).toHaveLength(16);
    const all = rows.reduce((n, r) => n + r.objects.filter((o) => layerOf(o.ref.type) !== 'other').length, 0);

    expect(Object.values(m.totals).reduce((n, t) => n + t.objects, 0)).toBe(all);
    expect(m.totals.fleet.rows).toBe(1);
  });
});

describe('row groups and risk names', () => {
  it('splits the OWASP code from its name', () => {
    expect(riskParts('LLM06:2026 Unbounded Consumption')).toEqual({ code: 'LLM06:2026', name: 'Unbounded Consumption' });
    expect(riskParts('Shadow AI')).toEqual({ code: '', name: 'Shadow AI' });
    expect(groupOf('LLM01:2026 Prompt Injection')).toBe('owasp');
    expect(groupOf('Tenant isolation')).toBe('platform');
  });
});

describe('filters', () => {
  it('round-trips through the URL query and drops what it does not know', () => {
    const f = filtersFromQuery({
      tone: 'none,ok,bogus', layer: 'neuvector', gap: '1', q: 'guard'
    });

    expect(f).toEqual({
      tones: ['none', 'ok'], layer: 'neuvector', gap: true, q: 'guard'
    });
    expect(filtersFromQuery(filtersToQuery(f) as any)).toEqual(f);
    expect(filtersFromQuery({ layer: 'evil' }).layer).toBeNull();
    expect(filtersToQuery(NO_FILTERS)).toEqual({
      tone: undefined, layer: undefined, gap: undefined, q: undefined
    });
    expect(isFiltered(NO_FILTERS)).toBe(false);
  });

  it('matches rows by tone, layer, gap and text in object names', () => {
    const rows = fixtureRows();
    const ids = (f: any) => rows.filter((r) => matches(r, { ...NO_FILTERS, ...f })).map((r) => r.row.id);

    expect(ids({ tones: ['none'] })).toContain('C07');
    expect(ids({ layer: 'fleet' })).toEqual(['C14']);
    expect(ids({ gap: true }).every((id) => rows.find((r) => r.row.id === id)!.row.gap)).toBe(true);
    expect(ids({ q: 'sample-budgets' })).toEqual(['C06']);
    expect(ids({ q: 'c01' })).toEqual(['C01']);
  });
});

describe('small helpers', () => {
  it('finds neighbours and clamps quota bars', () => {
    expect(neighbours(['C01', 'C02', 'C03'], 'C02')).toEqual({ prev: 'C01', next: 'C03' });
    expect(neighbours(['C01'], 'C01')).toEqual({ prev: null, next: null });
    expect(neighbours(['C01'], 'X')).toEqual({ prev: null, next: null });
    expect(barFraction(3, 4)).toBe(0.75);
    expect(barFraction(9, 4)).toBe(1);
    expect(barFraction(1, 0)).toBe(1);
    expect(barFraction(undefined, 4)).toBeUndefined();
  });
});
