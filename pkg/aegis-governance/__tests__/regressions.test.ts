import { mount } from '@vue/test-utils';
import { agentgatewayChip } from '../utils/chip';
import { emptyDrift, observeList } from '../utils/drift';
import { toYaml } from '../utils/yaml';
import { listFor, typeState } from '../utils/source';
import { actions, aegisState, getters as aegisGetters, mutations } from '../store/aegis';
import DashboardCard from '../components/DashboardCard.vue';
import { KObj, TYPES } from '../types';

function storeWith(state: any, extra: Record<string, any> = {}) {
  const g: Record<string, any> = { ...extra };

  for (const [k, fn] of Object.entries(aegisGetters)) {
    Object.defineProperty(g, `aegis/${ k }`, { get: () => (fn as any)(state) });
  }

  return {
    state, getters: g, dispatch: jest.fn(), commit: (n: string, p: any) => (mutations as any)[n.replace('aegis/', '')](state, p)
  };
}

describe('review fixes', () => {
  it('agentgateway: a False condition wins regardless of ancestor order', () => {
    const none = { ancestorRef: { kind: 'Gateway', name: 'a' }, conditions: [] };
    const bad = { ancestorRef: { kind: 'Gateway', name: 'b' }, conditions: [{ type: 'Accepted', status: 'False' }, { type: 'Attached', status: 'True' }] };
    const detached = { ancestorRef: { kind: 'Gateway', name: 'c' }, conditions: [{ type: 'Accepted', status: 'True' }, { type: 'Attached', status: 'False' }] };
    const pol = (ancestors: any[]): KObj => ({ metadata: { name: 'p', generation: 1 }, status: { ancestors } });

    expect(agentgatewayChip(pol([none, bad]))).toMatchObject({ tone: 'error', text: 'not Accepted' });
    expect(agentgatewayChip(pol([bad, none]))).toMatchObject({ tone: 'error', text: 'not Accepted' });
    expect(agentgatewayChip(pol([none, detached]))).toMatchObject({ tone: 'error', text: 'not Attached' });
  });

  it('yaml: quotes strings that start with an indicator or read as numbers', () => {
    const out = toYaml({
      a: '@timestamp', '@type': 'x', b: '- foo', c: '-', d: '.5', e: '.inf', f: 'plain-value'
    });

    expect(out).toContain('a: "@timestamp"');
    expect(out).toContain('"@type": x');
    expect(out).toContain('b: "- foo"');
    expect(out).toContain('c: "-"');
    expect(out).toContain('d: ".5"');
    expect(out).toContain('e: ".inf"');
    expect(out).toContain('f: plain-value');
  });

  it('a Fleet sync that rewrites a BundleDeployment spec is not reported as an edit', () => {
    const s = emptyDrift();
    const bd = (deploymentID: string, g: number): KObj => ({
      metadata: {
        name: 'policies-gateway', uid: 'bd', generation: g
      },
      spec:   { deploymentID },
      status: {}
    });

    observeList(s, TYPES.BUNDLE_DEPLOY, [bd('s-1', 1)], 1);
    expect(observeList(s, TYPES.BUNDLE_DEPLOY, [bd('s-2', 2)], 2)).toEqual([]);
  });

  it('simulate twice within the revert window still ends RESTORED to the pristine spec', () => {
    jest.useFakeTimers();
    const state = aegisState();
    const c = { state, commit: (n: string, p: any) => (mutations as any)[n](state, p) };

    mutations.setFixtureMode(state, true);
    const before = JSON.stringify(state.fixtures[TYPES.AGPOL].find((o) => o.metadata.name === 'sample-guardrails')!.spec);

    actions.simulateEditAndRevert(c);
    actions.simulateEditAndRevert(c);
    jest.advanceTimersByTime(20000);
    const after = JSON.stringify(state.fixtures[TYPES.AGPOL].find((o) => o.metadata.name === 'sample-guardrails')!.spec);

    expect(after).toBe(before);
    expect(state.simulating).toBeNull();
    jest.useRealTimers();
  });

  it('a "ready" type whose cluster store was reset reads as loading, not as an empty list', () => {
    const state = aegisState();

    state.typeState = { [TYPES.CAP]: 'ready' };
    const store = storeWith(state, { 'cluster/haveAll': () => false, 'cluster/all': () => [] });

    expect(typeState(store, TYPES.CAP)).toBe('loading');
    expect(listFor(store, TYPES.CAP)).toEqual([]);
  });

  it('prefetch lists a "ready" type again once the shell no longer has it', async() => {
    const state = aegisState();

    state.typeState = { [TYPES.CAP]: 'ready' };
    const dispatch = jest.fn().mockResolvedValue([]);

    await actions.prefetch({
      state, dispatch, commit: (n: string, p: any) => (mutations as any)[n](state, p), rootGetters: { 'cluster/haveAll': () => false, 'cluster/schemaFor': () => ({}) }
    }, { types: [TYPES.CAP] });
    expect(dispatch).toHaveBeenCalledWith('cluster/findAll', { type: TYPES.CAP }, { root: true });
  });

  it('a cluster switch forgets type state and the live timeline', () => {
    const state = aegisState();

    mutations.bindCluster(state, 'local');
    state.typeState = { [TYPES.CAP]: 'ready' };
    mutations.observeTypeList(state, {
      type: TYPES.CAP, items: [{ metadata: { name: 'p', uid: 'u' }, spec: {} }], now: 1
    });
    mutations.bindCluster(state, 'c-abc12');
    expect(state.typeState).toEqual({});
    expect(Object.keys(state.live.drift.tracks)).toHaveLength(0);
  });

  it('logout resets the module', () => {
    const state = aegisState();

    state.typeState = { [TYPES.CAP]: 'ready' };
    actions.onLogout({ commit: (n: string, p: any) => (mutations as any)[n](state, p) });
    expect(state.typeState).toEqual({});
  });

  it('the dashboard card ignores fixture mode and stays grey with no live data', () => {
    const state = aegisState();

    mutations.setFixtureMode(state, true);
    const store = storeWith(state, { 'cluster/all': () => [] });
    const w = mount(DashboardCard, {
      global: {
        mocks: { $store: store, $route: { params: { cluster: 'local' } } },
        stubs: { 'router-link': { template: '<a><slot /></a>' } }
      }
    });

    const segs = w.findAll('[data-testid^="ag-seg-"]');

    expect(segs.length === 0 || segs.every((d) => d.attributes('data-tone') === 'none')).toBe(true);
    expect(w.text()).not.toContain('f1c7f1c');
  });

  it('fixture and live timelines stay apart', () => {
    const state = aegisState();
    const o = (spec: any, g: number): KObj => ({
      metadata: {
        name: 'p', uid: 'u', generation: g
      },
      spec
    });

    mutations.observeTypeList(state, {
      type: TYPES.CAP, items: [o(1, 1)], now: 1, fixture: true
    });
    mutations.observeTypeList(state, {
      type: TYPES.CAP, items: [o(2, 2)], now: 2, fixture: true
    });
    expect(state.fx.events).toHaveLength(1);
    expect(state.live.events).toHaveLength(0);
  });
});
