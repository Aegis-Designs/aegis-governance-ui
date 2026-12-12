/**
 * 0.2.0 Ledger layout: the ring, tone filters, cards that open in place, chip
 * facts one level deeper, the layer matrix, the tabbed drawer and Esc stepping
 * back out one level at a time.
 */
import { mount } from '@vue/test-utils';
import Ledger from '../pages/Ledger.vue';
import RowDrawer from '../components/RowDrawer.vue';
import DashboardCard from '../components/DashboardCard.vue';
import { aegisState, getters as aegisGetters, mutations } from '../store/aegis';
import { SAMPLE_CONTROLS, resolveRow } from '../utils/ledger';
import { CONTROLS_ID } from '../utils/source';

function makeStore({ fixtures = true, map = false } = {}) {
  const state = aegisState();

  if (fixtures) {
    mutations.setFixtureMode(state, true);
  }
  const g: Record<string, any> = {};

  for (const [k, fn] of Object.entries(aegisGetters)) {
    Object.defineProperty(g, `aegis/${ k }`, { get: () => (fn as any)(state) });
  }
  g['cluster/all'] = () => [];
  const cm = { metadata: { uid: 'cm-1', resourceVersion: '1' }, data: { 'controls.json': JSON.stringify(SAMPLE_CONTROLS) } };

  g['cluster/byId'] = (t: string, id: string) => (map && t === 'configmap' && id === CONTROLS_ID ? cm : undefined);
  if (map) {
    state.controlsState = 'ready';
  }

  return {
    state, getters: g, dispatch: jest.fn().mockResolvedValue(undefined), commit: jest.fn()
  };
}

/** A router stand-in that applies replace() to a reactive route, as the real one does. */
async function mountLedger(query: Record<string, string> = {}) {
  const { reactive } = await import('vue');
  const $route = reactive({ params: { cluster: 'local' }, query: { ...query } as Record<string, any> });
  const $router = {
    replace: jest.fn((to: any) => {
      $route.query = { ...to.query };
    }),
    push: jest.fn(),
  };
  const w = mount(Ledger, {
    attachTo: document.body,
    global:   {
      mocks: {
        $store: makeStore(), $route, $router
      },
      stubs: { 'router-link': { template: '<a><slot /></a>' } },
    },
  });

  return {
    w, $route, $router
  };
}

const esc = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
const key = (k: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k }));

describe('Ledger layout', () => {
  it('draws a ring segment per row, tone on each, and groups cards OWASP then platform', async() => {
    const { w } = await mountLedger();
    const segs = w.findAll('[data-testid^="aegis-seg-"]');

    expect(segs).toHaveLength(16);
    expect(w.find('[data-testid="aegis-seg-C07"]').attributes('data-tone')).toBe('none');
    const titles = w.findAll('.aegis-group-title').map((h) => h.text());

    expect(titles[0]).toContain('OWASP LLM Top 10 (2026)');
    expect(titles[1]).toContain('Platform');
    w.unmount();
  });

  it('shows each row as a chip mix in words, not a verdict', async() => {
    const { w } = await mountLedger();
    const c06 = w.find('[data-testid="aegis-row-C06"]');

    expect(c06.find('[data-testid="aegis-mix"]').text()).toMatch(/\d+ (True|declared|no data)/);
    expect(c06.text()).not.toMatch(/reads True/);
    w.unmount();
  });

  it('filters by tone through the URL, dims the ring, and clears', async() => {
    const { w, $route } = await mountLedger();

    await w.find('[data-testid="aegis-tone-none"]').trigger('click');
    expect($route.query.tone).toBe('none');
    const shown = w.findAll('article[data-testid^="aegis-row-"]');

    expect(shown.length).toBeGreaterThan(0);
    expect(shown.every((c) => c.attributes('data-tone') === 'none')).toBe(true);
    expect(w.findAll('.aegis-seg-dim').length).toBe(16 - shown.length);
    await w.find('[data-testid="aegis-clear"]').trigger('click');
    expect($route.query.tone).toBeUndefined();
    w.unmount();
  });

  it('filters by layer and by text', async() => {
    const { w } = await mountLedger({ layer: 'fleet' });

    expect(w.findAll('article[data-testid^="aegis-row-"]').map((c) => c.attributes('data-testid'))).toEqual(['aegis-row-C14']);
    w.unmount();
    const t = await mountLedger({ q: 'nothing-is-called-this' });

    expect(t.w.find('[data-testid="aegis-nomatch"]').exists()).toBe(true);
    t.w.unmount();
  });

  it('opens a card in place, shows a chip\'s facts one level deeper, and Esc steps back out', async() => {
    const { w, $route } = await mountLedger({ tone: 'ok' });
    const card = () => w.find('[data-testid="aegis-row-C04"]');

    await card().find('.aegis-card-head').trigger('click');
    expect(card().classes()).toContain('open');
    await card().find('.aegis-chip').trigger('click');
    expect(card().find('[data-testid="aegis-facts-inline"]').exists()).toBe(true);

    esc();
    await w.vm.$nextTick();
    expect(card().find('[data-testid="aegis-facts-inline"]').exists()).toBe(false);
    expect(card().classes()).toContain('open');

    esc();
    await w.vm.$nextTick();
    expect(card().classes()).not.toContain('open');

    esc();
    await w.vm.$nextTick();
    expect($route.query.tone).toBeUndefined();
    w.unmount();
  });

  it('moves with j and k, opens details with o, and Esc closes the drawer', async() => {
    const { w, $route } = await mountLedger();

    key('j');
    key('j');
    await w.vm.$nextTick();
    expect(w.find('[data-testid="aegis-row-C02"]').classes()).toContain('current');
    key('o');
    await w.vm.$nextTick();
    expect($route.query.row).toBe('C02');
    expect(w.find('[data-testid="aegis-drawer"]').exists()).toBe(true);
    key('j');
    await w.vm.$nextTick();
    expect($route.query.row).toBe('C03');
    esc();
    await w.vm.$nextTick();
    expect($route.query.row).toBeUndefined();
    w.unmount();
  });

  it('switches to the layer matrix, and a cell opens that row on its Objects tab', async() => {
    const { w, $route } = await mountLedger({ view: 'matrix' });

    expect(w.find('[data-testid="aegis-matrix"]').exists()).toBe(true);
    expect(w.findAll('[data-testid^="aegis-mrow-"]')).toHaveLength(16);
    await w.find('[data-testid="aegis-cell-C14-fleet"]').trigger('click');
    expect($route.query.row).toBe('C14');
    await w.vm.$nextTick();
    expect(w.find('[data-testid="aegis-tab-objects"]').attributes('aria-selected')).toBe('true');
    w.unmount();
  });

  it('keeps the view toggle in the query', async() => {
    const { w, $route } = await mountLedger();

    await w.find('[data-testid="aegis-view-matrix"]').trigger('click');
    expect($route.query.view).toBe('matrix');
    await w.find('[data-testid="aegis-view-cards"]').trigger('click');
    expect($route.query.view).toBeUndefined();
    w.unmount();
  });
});

describe('Row drawer tabs', () => {
  const store = makeStore();
  const list = (t: string) => store.state.fixtures[t] || [];
  const row = (id: string) => resolveRow(SAMPLE_CONTROLS.rows.find((r) => r.id === id)!, list, () => 'ready');
  const g = { mocks: { $store: store }, stubs: { 'router-link': { template: '<a><slot /></a>' } } };

  it('offers Tenants only when the row has tenants, and steps with prev and next', async() => {
    const w = mount(RowDrawer, {
      props: {
        resolved: row('C06'), commit: SAMPLE_CONTROLS.source.commit, prev: 'C05', next: 'C07'
      },
      global: g
    });

    expect(w.find('[data-testid="aegis-tab-tenants"]').exists()).toBe(true);
    await w.find('[data-testid="aegis-next"]').trigger('click');
    expect(w.emitted('go')![0]).toEqual(['C07']);
    const c01 = mount(RowDrawer, { props: { resolved: row('C01'), commit: SAMPLE_CONTROLS.source.commit }, global: g });

    expect(c01.find('[data-testid="aegis-tab-tenants"]').exists()).toBe(false);
    expect(c01.find('[data-testid="aegis-prev"]').attributes('disabled')).toBeDefined();
  });

  it('opens one object, grows the breadcrumb, and Esc goes back to the list before closing', async() => {
    const w = mount(RowDrawer, {
      props: {
        resolved: row('C01'), commit: SAMPLE_CONTROLS.source.commit, initialTab: 'objects'
      },
      global: g
    });

    await w.find('[data-testid="aegis-obj-sample-guardrails"]').trigger('click');
    expect(w.find('[data-testid="aegis-object"]').exists()).toBe(true);
    expect(w.find('[data-testid="aegis-crumb-tail"]').text()).toBe('sample-guardrails');
    await w.trigger('keydown', { key: 'Escape' });
    expect(w.find('[data-testid="aegis-object"]').exists()).toBe(false);
    expect(w.emitted('close')).toBeUndefined();
    await w.trigger('keydown', { key: 'Escape' });
    expect(w.emitted('close')).toHaveLength(1);
  });

  it('moves between tabs with the arrow keys', async() => {
    const w = mount(RowDrawer, { props: { resolved: row('C01'), commit: SAMPLE_CONTROLS.source.commit }, global: g });

    await w.find('[data-testid="aegis-tab-summary"]').trigger('keydown', { key: 'ArrowRight' });
    expect(w.find('[data-testid="aegis-tab-objects"]').attributes('aria-selected')).toBe('true');
    await w.find('[data-testid="aegis-tab-objects"]').trigger('keydown', { key: 'ArrowLeft' });
    expect(w.find('[data-testid="aegis-tab-summary"]').attributes('aria-selected')).toBe('true');
  });
});

describe('Dashboard card', () => {
  it('draws the ring and sends a segment click to that row', async() => {
    const store = makeStore({ fixtures: false, map: true });
    const push = jest.fn();
    const w = mount(DashboardCard, {
      global: {
        mocks: {
          $store: store, $route: { params: { cluster: 'local' }, query: {} }, $router: { push }
        },
        stubs: { 'router-link': { template: '<a><slot /></a>' } },
      },
    });

    expect(w.findAll('[data-testid^="aegis-seg-"]')).toHaveLength(16);
    await w.find('[data-testid="aegis-seg-C03"]').trigger('click');
    expect(push.mock.calls[0][0]).toMatchObject({ query: { row: 'C03' }, params: { product: 'aegis-governance' } });
  });
});
