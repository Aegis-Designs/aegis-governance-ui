/**
 * Shared test harness for the 0.5.0 Controls page: a stand-in for the
 * dashboard's Vuex store with the getters the extension reads, and a router
 * stand-in whose replace() applies params and query to a reactive route, as
 * the real router does. Not a test file itself (testMatch is *.test.ts).
 */
import { mount } from '@vue/test-utils';
import { reactive } from 'vue';
import Controls from '../pages/Controls.vue';
import { aegisState, getters as aegisGetters, mutations } from '../store/aegis';
import { SAMPLE_CONTROLS } from '../utils/ledger';
import { CONTROLS_ID } from '../utils/source';

export interface StoreOpts {
  fixtures?: boolean;
  map?: boolean;
  clusterAll?: Record<string, any[]>;
  typeState?: Record<string, string>;
  liz?: boolean;
}

export function makeStore({
  fixtures = true, map = false, clusterAll = {}, typeState = {}, liz = false
}: StoreOpts = {}) {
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
  const cm = { metadata: { uid: 'cm-1', resourceVersion: '1' }, data: { 'controls.json': JSON.stringify(SAMPLE_CONTROLS) } };

  g['cluster/byId'] = (t: string, id: string) => (map && t === 'configmap' && id === CONTROLS_ID ? cm : undefined);
  if (map) {
    state.controlsState = 'ready';
  }
  g['wm/tabs'] = [];
  if (liz) {
    g['rancher-ai-ui/input/text'] = '';
  }
  const calls: any[] = [];

  return {
    state,
    getters:  g,
    calls,
    dispatch: jest.fn((...a: any[]) => {
      calls.push(['dispatch', ...a]);

      return Promise.resolve(a[0] === 'ui-context/add' ? 'ctx-1' : undefined);
    }),
    commit: jest.fn((name: string, payload: any) => {
      calls.push(['commit', name, payload]);
      const m = (mutations as any)[name.replace('aegis/', '')];

      if (name.startsWith('aegis/') && m) {
        m(state, payload);
      }
    }),
  };
}

export function makeRoute(params: Record<string, any> = {}, query: Record<string, any> = {}) {
  const $route = reactive({
    params: {
      cluster: 'local', product: 'aegis-governance', ...params
    } as Record<string, any>,
    query: { ...query } as Record<string, any>
  });
  const $router = {
    replace: jest.fn((to: any) => {
      $route.params = { ...(to.params || $route.params) };
      $route.query = { ...(to.query || {}) };

      return Promise.resolve();
    }),
    push: jest.fn(),
  };

  return { $route, $router };
}

export const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const live: { unmount: () => void }[] = [];

// A test that fails before its own unmount must not leave a page listening on window.
afterEach(() => {
  while (live.length) {
    try {
      live.pop()?.unmount();
    } catch (e) {
      // already unmounted
    }
  }
});

export const STUBS = { 'router-link': { props: ['to'], template: '<a :data-to="JSON.stringify(to)"><slot /></a>' } };

export async function mountControls({
  params = {}, query = {}, store = makeStore(), width = 0
}: { params?: Record<string, any>; query?: Record<string, any>; store?: any; width?: number } = {}) {
  const { $route, $router } = makeRoute(params, query);
  const proto = HTMLElement.prototype as any;
  const old = proto.getBoundingClientRect;

  // The page measures its own width once on mount; jsdom reports 0 unless told otherwise.
  proto.getBoundingClientRect = function() {
    return {
      width: width || 0, height: 0, top: 0, left: 0, right: width || 0, bottom: 0, x: 0, y: 0, toJSON: () => ({})
    };
  };
  const w = mount(Controls, {
    attachTo: document.body,
    global:   {
      mocks: {
        $store: store, $route, $router
      },
      stubs: STUBS,
    },
  });

  proto.getBoundingClientRect = old;
  live.push(w);
  // The peek renders one tick after the page has measured its width.
  await flush();

  return {
    w, $route, $router, store
  };
}

export const key = (k: string, init: Record<string, any> = {}) => {
  const e = new KeyboardEvent('keydown', {
    key: k, bubbles: true, cancelable: true, ...init
  });

  window.dispatchEvent(e);

  return e;
};

