import { mount } from '@vue/test-utils';
import AegisInForce from '../formatters/AegisInForce.vue';
import Ledger from '../pages/Ledger.vue';
import DashboardCard from '../components/DashboardCard.vue';
import RowDrawer from '../components/RowDrawer.vue';
import SessionStrip from '../components/SessionStrip.vue';
import { aegisState, getters as aegisGetters, mutations } from '../store/aegis';
import { SAMPLE_CONTROLS, resolveRow } from '../utils/ledger';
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

describe('Ledger page', () => {
  it('renders 16 rows from fixtures, the banner, and fake synced commits', () => {
    const store = makeStore({ fixtures: true });
    const w = mount(Ledger, { global: global(store) });

    expect(w.findAll('article[data-testid^="aegis-row-"]')).toHaveLength(16);
    expect(w.find('[data-testid="aegis-fixture-banner"]').exists()).toBe(true);
    expect(w.find('[data-testid="aegis-repo-sample-platform"]').text()).toMatch(/^sample-platform\s*@f1c7f1c$/);
    expect(w.find('[data-testid="aegis-row-C07"]').classes()).toContain('aegis-row-none');
  });

  it('shows nothing but a banner when the cluster has no control map', () => {
    const store = makeStore();
    const w = mount(Ledger, { global: global(store) });

    expect(w.findAll('article[data-testid^="aegis-row-"]')).toHaveLength(0);
    expect(w.find('[data-testid="aegis-nomap"]').exists()).toBe(true);
  });

  it('with a live map but no objects loaded, every row is grey', () => {
    const store = makeStore({ map: true });
    const w = mount(Ledger, { global: global(store) });
    const rows = w.findAll('article[data-testid^="aegis-row-"]');

    expect(rows).toHaveLength(16);
    expect(rows.every((r) => r.classes().includes('aegis-row-none'))).toBe(true);
  });

  it('opens the drawer for ?row=', () => {
    const store = makeStore({ fixtures: true });
    const w = mount(Ledger, { global: global(store, route({ row: 'C06' })) });

    expect(w.find('[data-testid="aegis-drawer"]').exists()).toBe(true);
    expect(w.find('[data-testid="aegis-budgets"]').text()).toContain('tenant-b');
  });
});

describe('Row drawer', () => {
  const store = makeStore({ fixtures: true });
  const list = (t: string) => store.state.fixtures[t] || [];
  const row = (id: string) => resolveRow(SAMPLE_CONTROLS.rows.find((r) => r.id === id)!, list, () => 'ready');

  it('links files at the pinned commit, never at a branch', () => {
    const w = mount(RowDrawer, {
      props: {
        resolved: row('C01'), commit: SAMPLE_CONTROLS.source.commit, repoUrl: 'https://github.com/example/sample-lab'
      },
      global: global(store)
    });
    const hrefs = w.findAll('a').map((a) => a.attributes('href'));

    expect(hrefs.length).toBeGreaterThan(0);
    expect(hrefs.every((h) => h?.includes(`/${ SAMPLE_CONTROLS.source.commit }/`))).toBe(true);
  });

  it('shows the live spec YAML of the picked object and the guard table', () => {
    const w = mount(RowDrawer, { props: { resolved: row('C01'), commit: SAMPLE_CONTROLS.source.commit }, global: global(store) });

    expect(w.find('[data-testid="aegis-yaml"]').text()).toContain('promptGuard:');
    expect(w.text()).toContain('prompt-injection');
    expect(w.text()).toContain('Accepted and Attached mean');
  });

  it('says what it does not show for budgets', () => {
    const w = mount(RowDrawer, { props: { resolved: row('C06'), commit: SAMPLE_CONTROLS.source.commit }, global: global(store) });

    expect(w.text()).toContain('Live budget left');
  });
});

describe('Session strip and card', () => {
  it('starts empty and lists events as they come', () => {
    const store = makeStore({ fixtures: true });
    const w = mount(SessionStrip, { global: global(store) });

    expect(w.find('[data-testid="aegis-strip-empty"]').exists()).toBe(true);
    expect(w.find('[data-testid="aegis-simulate"]').exists()).toBe(true);
  });

  it('the card draws 16 dots from the live map, grey when no data', () => {
    const store = makeStore({ map: true });
    const w = mount(DashboardCard, { global: global(store) });
    const dots = w.findAll('[data-testid^="aegis-dot-"]');

    expect(dots).toHaveLength(16);
    expect(dots.every((d) => d.attributes('data-tone') === 'none')).toBe(true);
  });

  it('the card says so when there is no map', () => {
    const w = mount(DashboardCard, { global: global(makeStore()) });

    expect(w.find('[data-testid="aegis-card-nomap"]').exists()).toBe(true);
  });
});
