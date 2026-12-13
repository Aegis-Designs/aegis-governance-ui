import { mount } from '@vue/test-utils';
import AegisInForce from '../formatters/AegisInForce.vue';
import { aegisState, getters as aegisGetters, mutations } from '../store/aegis';
import { SAMPLE_CONTROLS } from '../utils/ledger';
import { TYPES } from '../types';
import { CONTROLS_ID } from '../utils/source';

/** A tiny stand-in for the dashboard's Vuex store with the getters our code reads. */
function makeStore({
  fixtures = false, clusterAll = {} as Record<string, any[]>, typeState = {} as Record<string, string>, map = false
} = {}) {
  const state = aegisState();

  if (fixtures) {
    mutations.setFixtureMode(state, true);
  }
  state.typeState = typeState as any;
  const g: Record<string, any> = {};

  for (const [k, fn] of Object.entries(aegisGetters)) {
    Object.defineProperty(g, `aegis/${ k }`, { get: () => (fn as any)(state) });
  }
  g['cluster/all'] = (t: string) => clusterAll[t] || [];
  // A live control map ConfigMap, as the lab would apply it
  const cm = { metadata: { uid: 'cm-1', resourceVersion: '1' }, data: { 'controls.json': JSON.stringify(SAMPLE_CONTROLS) } };

  g['cluster/byId'] = (t: string, id: string) => (map && t === 'configmap' && id === CONTROLS_ID ? cm : undefined);
  if (map) {
    state.controlsState = 'ready';
  }
  g['i18n/t'] = (k: string) => k;

  return {
    state,
    getters:  g,
    dispatch: jest.fn().mockResolvedValue(undefined),
    commit:   (name: string, payload: any) => (mutations as any)[name.replace('aegis/', '')](state, payload),
  };
}

const route = (query: any = {}) => ({ params: { cluster: 'local' }, query });
const global = (store: any, $route = route()) => ({
  mocks: {
    $store: store, $route, $router: { replace: jest.fn() }
  },
  stubs: { 'router-link': { template: '<a><slot /></a>' } },
});

const healthyCap = {
  type:     TYPES.CAP,
  metadata: {
    name: 'sample-trusted-registries', uid: 'fixture-u1', annotations: { 'objectset.rio.cattle.io/id': 'default-sample-admission-cattle-fleet-local-system' }
  },
  spec:     { mode: 'protect' },
  status:   { mode: 'protect', conditions: [{ type: 'PolicyActive', status: 'True' }, { type: 'PolicyUniquelyReachable', status: 'True' }] },
};

describe('In force column', () => {
  it('is grey "type not found" when the store marked the type missing', () => {
    const store = makeStore({ typeState: { [TYPES.CAP]: 'missing' } });
    const w = mount(AegisInForce, { props: { row: healthyCap }, global: global(store) });

    expect(w.find('[data-testid="aegis-chip-none"]').exists()).toBe(true);
    expect(w.text()).toContain('type not found');
  });

  it('is green for a healthy policy, with the bundle commit and OWASP rows in the popover', async() => {
    const bundle = {
      metadata: {
        name: 'sample-admission', namespace: 'fleet-local', labels: { 'fleet.cattle.io/commit': 'a'.repeat(40), 'fleet.cattle.io/repo-name': 'platform' }
      }
    };
    const store = makeStore({
      typeState: { [TYPES.CAP]: 'ready', [TYPES.BUNDLE]: 'ready' }, clusterAll: { [TYPES.BUNDLE]: [bundle] }, map: true
    });
    const w = mount(AegisInForce, { props: { row: healthyCap }, global: global(store) });

    expect(w.find('[data-testid="aegis-chip-ok"]').exists()).toBe(true);
    await w.find('button').trigger('click');
    expect(w.text()).toContain('bundle sample-admission @aaaaaaa');
    expect(w.text()).toContain('C04');
  });

  it('turns amber and says edited when the session saw the spec move', () => {
    const store = makeStore({ typeState: { [TYPES.CAP]: 'ready' } });

    mutations.observeTypeList(store.state, {
      type: TYPES.CAP, items: [healthyCap as any], now: 1
    });
    const edited = { ...healthyCap, spec: { mode: 'protect', extra: 1 } };

    mutations.observeTypeList(store.state, {
      type: TYPES.CAP, items: [edited as any], now: 2
    });
    const w = mount(AegisInForce, { props: { row: edited }, global: global(store) });

    expect(w.find('[data-testid="aegis-chip-warn"]').exists()).toBe(true);
    expect(w.text()).toContain('edited');
  });
});
