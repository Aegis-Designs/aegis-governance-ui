/**
 * "How to fix" (0.5.0): 0.3.1's Fix this brief, now a section of the peek.
 * Its buttons copy a Claude Code prompt, the gate commands or a triage note;
 * Ask Liz fills her input and opens her panel; and the most pressing line and
 * ?fix= links land on it.
 *
 * Replaces the FixBrief modal tests and the Ledger card-button tests (0.3.0 to
 * 0.4.0). The Esc order of the modal has no successor: the section is inline.
 */
import { mount } from '@vue/test-utils';
import FixSection from '../components/FixSection.vue';
import MostPressing from '../components/MostPressing.vue';
import { resolveAll, SAMPLE_CONTROLS } from '../utils/ledger';
import { mostPressing } from '../utils/rank';
import { buildFixtures } from '../utils/fixtures';
import { buildBrief } from '../utils/remedy';
import { askLiz } from '../utils/actions';
import { flush, makeStore, mountControls } from './harness';

const doc = SAMPLE_CONTROLS;
const sample = (id: string) => doc.rows.find((r) => r.id === id)!;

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

function mountFix(id: string) {
  return mount(FixSection, { props: { brief: buildBrief(sample(id), doc)!, repoUrl: 'https://github.com/example/sample-lab' } });
}

describe('How to fix section', () => {
  it('a pull-request gap copies a Claude Code prompt, then the gate commands', async() => {
    const w = mountFix('C04');

    expect(w.find('[data-testid="ag-copy-triage"]').exists()).toBe(false);
    expect(w.findAll('ol li')).toHaveLength(5);
    await w.find('[data-testid="ag-copy-fix"]').trigger('click');
    await flush();
    expect(clip).toContain('scripts/validate.sh until it reports 0 FAIL');
    expect(clip).toContain('SAMPLE-04');
    expect(clip).toContain('Control C04');
    expect(w.find('[data-testid="ag-fix-status"]').text()).toBe('Copied');
    expect(w.find('[data-testid="ag-fix-status"]').attributes('aria-live')).toBe('polite');
    await w.find('[data-testid="ag-copy-gates"]').trigger('click');
    await flush();
    expect(clip).toContain('# SAMPLE-04');
    expect(clip).toContain('kubectl get sample -l gate=sample-04');
  });

  it('a Needs triage gap explains why and offers no Claude Code prompt', async() => {
    const w = mountFix('C10');

    expect(w.attributes('data-kind')).toBe('escalate');
    expect(w.find('[data-testid="ag-copy-fix"]').exists()).toBe(false);
    expect(w.find('[data-testid="ag-fix-escalate"]').text()).toContain('This fix needs sign-off first.');
    expect(w.find('[data-testid="ag-fix-escalate"]').text()).toContain('promoting a NeuVector rule or process profile to Protect');
    await w.find('[data-testid="ag-copy-triage"]').trigger('click');
    await flush();
    expect(clip).toContain('Why it needs triage');
  });

  it('a checklist gap lists its steps and offers no Claude Code prompt', () => {
    const w = mountFix('C14');

    expect(w.find('[data-testid="ag-copy-fix"]').exists()).toBe(false);
    expect(w.findAll('ol li').map((li) => li.text())).toEqual(['Add a ruleset on main that requires a pull request', 'require the validate check', 'record the change in the decision log']);
  });

  it('links each file at the map\'s commit', () => {
    const w = mountFix('C04');
    const hrefs = w.findAll('a').map((a) => a.attributes('href'));

    expect(hrefs.length).toBeGreaterThan(0);
    expect(hrefs.every((h) => h?.includes(`/blob/${ doc.source.commit }/`))).toBe(true);
  });

  it('shows the text to copy by hand when the browser refuses the clipboard', async() => {
    (navigator.clipboard.writeText as jest.Mock).mockRejectedValueOnce(new Error('denied'));
    (document as any).execCommand = jest.fn(() => false);
    const w = mountFix('C04');

    await w.find('[data-testid="ag-copy-fix"]').trigger('click');
    await flush();
    expect((w.find('textarea').element as HTMLTextAreaElement).value).toContain('Control C04');
    expect(w.find('[data-testid="ag-fix-status"]').text()).toContain('refused the clipboard');
  });
});

describe('Liz', () => {
  it('Ask Liz adds the control as ui-context, fills her input and opens her panel; closing drops the context', async() => {
    const store = makeStore({ liz: true });
    const { w } = await mountControls({ params: { id: 'C04' }, store });

    await w.find('[data-testid="ag-ask-liz"]').trigger('click');
    await flush();
    const names = store.calls.map((c: any) => c[1]);

    expect(store.calls.find((c: any) => c[1] === 'ui-context/add')[2]).toMatchObject({ tag: 'aegis-governance-control', valueLabel: 'Control-C04' });
    expect(store.calls.find((c: any) => c[1] === 'rancher-ai-ui/input/text')[2]).toMatch(/Do not apply or change anything/);
    expect(names).toContain('wm/open');
    expect(clip).toBe('');
    expect(w.text()).toContain('Liz is open with this control as context.');
    w.unmount();
    expect(store.calls.map((c: any) => c[1])).toContain('ui-context/remove');
  });

  it('without Liz installed, askLiz copies the question and opens no panel', async() => {
    const store = makeStore();
    const r = await askLiz(store, buildBrief(sample('C04'), doc)!);

    expect(r).toMatchObject({ opened: false, copied: true });
    expect(store.calls.map((c: any) => c[1])).not.toContain('wm/open');
    expect(clip).toMatch(/Do not apply or change anything/);
  });
});

describe('getting to How to fix', () => {
  it('only controls with a gap or a remedy get the button; C10 reads Needs triage', async() => {
    const withFix: string[] = [];

    for (const r of doc.rows) {
      const { w } = await mountControls({ params: { id: r.id } });
      const b = w.find('[data-testid="ag-peek-fix"]');

      if (b.exists()) {
        withFix.push(`${ r.id }:${ b.text() }`);
      }
      w.unmount();
    }
    expect(withFix).toEqual(['C03:How to fix', 'C04:How to fix', 'C07:How to fix', 'C10:Needs triage', 'C12:How to fix', 'C14:How to fix', 'C16:How to fix']);
  });

  it('the most pressing line opens its control, and its fix button goes through ?fix=', async() => {
    const { w, $route } = await mountControls();

    await w.find('[data-testid="ag-pressing-open"]').trigger('click');
    await flush();
    expect($route.params.id).toBe('C06');
    expect($route.query.fix).toBeUndefined();
    // With the settling rows filtered out of the map, the worst thing left is an open gap.
    const gapOnly = { ...doc, rows: doc.rows.filter((r) => ['C10', 'C04', 'C01'].includes(r.id)) };
    const pressing = mostPressing(resolveAll(gapOnly, (t) => buildFixtures()[t] || [], () => 'ready'));
    const p = mount(MostPressing, { props: { pressing } });

    expect(p.text()).toContain('Improper output handling has an open gap.');
    expect(p.find('[data-testid="ag-pressing-fix"]').text()).toBe('Needs triage');
    await p.find('[data-testid="ag-pressing-fix"]').trigger('click');
    expect(p.emitted('fix')).toEqual([['C10']]);
  });

  it('a ?fix= link opens straight into the section', async() => {
    const { w } = await mountControls({ params: { id: 'C10' }, query: { fix: 'C10' } });

    expect(w.find('[data-testid="ag-fix-C10"]').attributes('data-kind')).toBe('escalate');
  });
});
