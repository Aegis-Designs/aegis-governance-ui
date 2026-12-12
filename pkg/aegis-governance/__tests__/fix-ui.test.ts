/**
 * The "Fix this" UI (0.3.0): buttons on cards and in the drawer, the brief's
 * three actions, Liz with and without her panel installed, and Esc order.
 */
import { mount } from '@vue/test-utils';
import Ledger from '../pages/Ledger.vue';
import FixBrief from '../components/FixBrief.vue';
import { aegisState, getters as aegisGetters, mutations } from '../store/aegis';
import { SAMPLE_CONTROLS } from '../utils/ledger';
import { buildBrief } from '../utils/remedy';

const doc = SAMPLE_CONTROLS;
const sample = (id: string) => doc.rows.find((r) => r.id === id)!;

function aegisStore() {
  const state = aegisState();

  mutations.setFixtureMode(state, true);
  const g: Record<string, any> = {};

  for (const [k, fn] of Object.entries(aegisGetters)) {
    Object.defineProperty(g, `aegis/${ k }`, { get: () => (fn as any)(state) });
  }
  g['cluster/all'] = () => [];

  return {
    state, getters: g, dispatch: jest.fn().mockResolvedValue(undefined), commit: jest.fn()
  };
}

/** A store with or without Liz's input module, recording every call. */
function lizStore(withLiz: boolean) {
  const calls: any[] = [];
  const getters: Record<string, any> = { 'wm/tabs': [{ id: 'kubectl' }] };

  if (withLiz) {
    getters['rancher-ai-ui/input/text'] = '';
  }

  return {
    calls,
    getters,
    state:    { wm: { tabs: [] } },
    commit:   jest.fn((...a) => calls.push(['commit', ...a])),
    dispatch: jest.fn((...a) => {
      calls.push(['dispatch', ...a]);

      return Promise.resolve(a[0] === 'ui-context/add' ? 'ctx-1' : undefined);
    }),
  };
}

let clip = '';

beforeEach(() => {
  clip = '';
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value:        {
      writeText: jest.fn((t: string) => {
        clip = t;

        return Promise.resolve();
      })
    },
  });
});

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function mountBrief(id: string, store: any = lizStore(true)) {
  return mount(FixBrief, {
    props:  { brief: buildBrief(sample(id), doc)!, repoUrl: 'https://github.com/example/sample-lab' },
    global: { mocks: { $store: store } },
  });
}

describe('Fix brief actions', () => {
  it('a PR row copies a Claude Code prompt, then the gate commands', async() => {
    const w = mountBrief('C04');

    expect(w.find('[data-testid="aegis-copy-note"]').exists()).toBe(false);
    await w.find('[data-testid="aegis-copy-claude"]').trigger('click');
    await flush();
    expect(clip).toContain('scripts/validate.sh until it reports 0 FAIL');
    expect(clip).toContain('SAMPLE-04');
    expect(w.find('[data-testid="aegis-fix-status"]').text()).toContain('Copied');
    await w.find('[data-testid="aegis-copy-gates"]').trigger('click');
    await flush();
    expect(clip).toContain('# SAMPLE-04');
    expect(clip).toContain('kubectl get sample -l gate=sample-04');
  });

  it('a Needs Chase row explains why and offers no Claude Code prompt', async() => {
    const w = mountBrief('C10');

    expect(w.attributes('data-kind') || w.find('[data-kind]').attributes('data-kind')).toBe('escalate');
    expect(w.find('[data-testid="aegis-copy-claude"]').exists()).toBe(false);
    expect(w.find('[data-testid="aegis-fix-escalate"]').text()).toContain('promoting a NeuVector rule or process profile to Protect');
    await w.find('[data-testid="aegis-copy-note"]').trigger('click');
    await flush();
    expect(clip).toContain('Why it needs Chase');
  });

  it('a checklist row lists the steps and offers no Claude Code prompt', () => {
    const w = mountBrief('C14');

    expect(w.find('[data-testid="aegis-copy-claude"]').exists()).toBe(false);
    expect(w.findAll('[data-testid="aegis-fix-checklist"] li')).toHaveLength(3);
  });

  it('Ask Liz adds the row as ui-context, fills her input and opens her panel; closing drops the context', async() => {
    const store = lizStore(true);
    const w = mountBrief('C04', store);

    await w.find('[data-testid="aegis-ask-liz"]').trigger('click');
    await flush();
    const names = store.calls.map((c) => c[1]);

    expect(names[0]).toBe('ui-context/add');
    expect(store.calls[0][2]).toMatchObject({ tag: 'aegis-ledger-row', valueLabel: 'Ledger-C04' });
    expect(names).toContain('rancher-ai-ui/input/text');
    expect(store.calls.find((c) => c[1] === 'rancher-ai-ui/input/text')[2]).toMatch(/Do not apply or change anything/);
    expect(names).toContain('wm/open');
    expect(store.calls.find((c) => c[1] === 'wm/open')[2]).toMatchObject({ id: 'rancher-ai-ui', component: 'ChatComponent' });
    expect(clip).toBe('');
    expect(w.find('[data-testid="aegis-fix-status"]').text()).toContain('Liz is open');
    w.unmount();
    expect(store.calls.map((c) => c[1])).toContain('ui-context/remove');
  });

  it('without Liz installed, the question is copied and no panel is opened', async() => {
    const store = lizStore(false);
    const w = mountBrief('C04', store);

    await w.find('[data-testid="aegis-ask-liz"]').trigger('click');
    await flush();
    expect(store.calls.map((c) => c[1])).not.toContain('wm/open');
    expect(clip).toMatch(/Do not apply or change anything/);
    expect(w.find('[data-testid="aegis-fix-status"]').text()).toContain('copied');
  });

  it('shows the text to copy by hand when the browser refuses the clipboard', async() => {
    (navigator.clipboard.writeText as jest.Mock).mockRejectedValueOnce(new Error('denied'));
    (document as any).execCommand = jest.fn(() => false);
    const w = mountBrief('C04');

    await w.find('[data-testid="aegis-copy-claude"]').trigger('click');
    await flush();
    expect(w.find('textarea').element.value).toContain('Ledger row C04');
  });

  it('Esc closes the brief', async() => {
    const w = mountBrief('C04');

    await w.find('[role="dialog"]').trigger('keydown', { key: 'Escape' });
    expect(w.emitted('close')).toHaveLength(1);
  });
});

describe('Fix buttons in the Ledger', () => {
  async function mountLedger(query: Record<string, string> = {}) {
    const { reactive } = await import('vue');
    const $route = reactive({ params: { cluster: 'local' }, query: { ...query } as Record<string, any> });
    const $router = {
      replace: jest.fn((to: any) => {
        $route.query = { ...to.query };
      })
    };
    const w = mount(Ledger, {
      attachTo: document.body,
      global:   {
        mocks: {
          $store: aegisStore(), $route, $router
        },
        stubs: { 'router-link': { template: '<a><slot /></a>' } },
      },
    });

    return { w, $route };
  }

  it('cards with a gap or a remedy get a button; C10 reads Needs Chase', async() => {
    const { w } = await mountLedger();
    const ids = w.findAll('[data-testid^="aegis-fix-btn-"]').map((b) => b.attributes('data-testid')!.replace('aegis-fix-btn-', ''));

    expect(ids).toEqual(['C03', 'C04', 'C07', 'C10', 'C12', 'C14', 'C16']);
    expect(w.find('[data-testid="aegis-fix-btn-C10"]').text()).toBe('Needs Chase');
    expect(w.find('[data-testid="aegis-fix-btn-C04"]').text()).toBe('Fix this');
    w.unmount();
  });

  it('a card button opens the brief through ?fix=, and Esc closes the brief before the drawer', async() => {
    const { w, $route } = await mountLedger({ row: 'C04' });

    await w.find('[data-testid="aegis-drawer-fix"]').trigger('click');
    expect($route.query.fix).toBe('C04');
    await w.vm.$nextTick();
    expect(w.find('[data-testid="aegis-fix-C04"]').exists()).toBe(true);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await w.vm.$nextTick();
    expect($route.query.fix).toBeUndefined();
    expect($route.query.row).toBe('C04');
    w.unmount();
  });

  it('a ?fix= link opens straight into the brief', async() => {
    const { w } = await mountLedger({ fix: 'C10' });

    expect(w.find('[data-testid="aegis-fix-C10"]').attributes('data-kind')).toBe('escalate');
    w.unmount();
  });
});
