/**
 * The peek (0.5.0): one control's whole record. Sections show only when they
 * have data, Needs triage replaces How to fix, "i of n" wraps, files link at
 * the pinned commit, and the panel is a column at 1000px and up and a dialog
 * sheet below, with focus back on the list after Esc.
 *
 * Replaces the RowDrawer checks in components.test.ts, layout.test.ts and
 * phase3.test.ts (0.4.0).
 */
import { flush, key, makeStore, mountControls } from './harness';
import { SAMPLE_CONTROLS } from '../utils/ledger';

const sections = (w: any) => w.findAll('[data-testid^="ag-sec-"]').map((s: any) => s.attributes('data-testid').replace('ag-sec-', ''));

describe('Control peek', () => {
  it('shows only the sections a control has data for', async() => {
    const c01 = await mountControls({ params: { id: 'C01' } });

    expect(sections(c01.w)).toEqual(['cluster', 'gates', 'spec', 'sources']);
    c01.w.unmount();

    const c06 = await mountControls({ params: { id: 'C06' } });

    expect(sections(c06.w)).toEqual(['cluster', 'gates', 'budgets', 'audit', 'spec', 'sources']);
    expect(c06.w.find('[data-testid="ag-sec-budgets"]').text()).toContain('tenant-b');
    expect(c06.w.find('[data-testid="ag-sec-budgets"]').text()).toContain('Budget left is not shown');
    c06.w.unmount();

    const c04 = await mountControls({ params: { id: 'C04' } });

    expect(sections(c04.w)).toEqual(['cluster', 'gates', 'fix', 'audit', 'spec', 'sources']);
    c04.w.unmount();
  });

  it('heads the peek with the plain name, the ids, the status and the sentence', async() => {
    const { w } = await mountControls({ params: { id: 'C10' } });
    const p = w.find('[data-testid="ag-peek-C10"]');

    expect(p.find('h2').text()).toBe('Improper output handling');
    expect(p.find('.ag-cp-sub').text()).toBe('C10 · LLM10:2026 · was LLM05:2025');
    expect(p.find('.ag-cp-status-line').text()).toContain('In force');
    expect(p.text()).toContain('Model output is trusted and run or shown without checks.');
    w.unmount();
  });

  it('Needs triage replaces How to fix, and its section offers a triage note, not a fix prompt', async() => {
    const { w } = await mountControls({ params: { id: 'C10' } });

    expect(w.find('[data-testid="ag-peek-fix"]').text()).toBe('Needs triage');
    expect(w.find('[data-testid="ag-fix-escalate"]').text()).toContain('promoting a NeuVector rule or process profile to Protect');
    expect(w.find('[data-testid="ag-copy-triage"]').exists()).toBe(true);
    expect(w.find('[data-testid="ag-copy-fix"]').exists()).toBe(false);
    w.unmount();
  });

  it('a pull-request gap reads How to fix and offers Copy to fix', async() => {
    const { w } = await mountControls({ params: { id: 'C04' } });

    expect(w.find('[data-testid="ag-peek-fix"]').text()).toBe('How to fix');
    expect(w.find('[data-testid="ag-copy-fix"]').exists()).toBe(true);
    expect(w.find('[data-testid="ag-fix-done"]').text()).toContain('signature policy admits it');
    w.unmount();
  });

  it('lists each gate with its recorded result, from docs/gates.md', async() => {
    const pass = await mountControls({ params: { id: 'C01' } });

    expect(pass.w.find('[data-testid="ag-gate-SAMPLE-01"] [data-testid="ag-gate-state"]').text()).toBe('Passed Jan 12, 2026');
    pass.w.unmount();
    const fail = await mountControls({ params: { id: 'C04' } });

    expect(fail.w.find('[data-testid="ag-gate-SAMPLE-04"] [data-testid="ag-gate-state"]').text()).toBe('Failed Jan 9, 2026');
    fail.w.unmount();
    const unknown = await mountControls({ params: { id: 'C07' } });

    expect(unknown.w.find('[data-testid="ag-gate-SAMPLE-07"] [data-testid="ag-gate-state"]').text()).toBe('Not recorded');
    unknown.w.unmount();
  });

  it('"i of n" counts in triage order and wraps at both ends', async() => {
    const { w, $route } = await mountControls({ params: { id: 'C15' } });

    expect(w.find('[data-testid="ag-peek-pos"]').text()).toBe('16 of 16');
    await w.find('[data-testid="ag-peek-next"]').trigger('click');
    await flush();
    expect($route.params.id).toBe('C06');
    expect(w.find('[data-testid="ag-peek-pos"]').text()).toBe('1 of 16');
    await w.find('[data-testid="ag-peek-prev"]').trigger('click');
    await flush();
    expect($route.params.id).toBe('C15');
    w.unmount();
  });

  it('links files and the map at the pinned commit, never at a branch', async() => {
    const { w } = await mountControls({ params: { id: 'C01' } });

    await w.find('[data-testid="ag-sec-sources"] summary').trigger('click');
    const hrefs = w.findAll('[data-testid="ag-sec-sources"] a').map((a: any) => a.attributes('href'));

    expect(hrefs.length).toBeGreaterThan(0);
    expect(hrefs.every((h: string) => h.includes(`/${ SAMPLE_CONTROLS.source.commit }/`))).toBe(true);
    w.unmount();
  });

  it('keeps the live spec in a collapsed section', async() => {
    const { w } = await mountControls({ params: { id: 'C01' } });
    const spec = w.find('[data-testid="ag-sec-spec"]');

    expect(spec.element.tagName).toBe('DETAILS');
    expect((spec.element as HTMLDetailsElement).open).toBe(false);
    expect(spec.find('[data-testid="ag-yaml"]').text()).toContain('promptGuard:');
    w.unmount();
  });

  it('shows tenant quotas and audit counts where the control has them', async() => {
    const c12 = await mountControls({ params: { id: 'C12' } });

    expect(c12.w.findAll('[data-testid="ag-tenant"]').map((t: any) => t.find('.ag-mono').text()).sort()).toEqual(['sample-sandbox-ns', 'sample-tenant-a-ns', 'sample-tenant-b-ns']);
    c12.w.unmount();
    const c13 = await mountControls({ params: { id: 'C13' } });

    expect(c13.w.find('[data-testid="ag-sec-audit"]').text()).toContain('1 fail, 0 pass');
    c13.w.unmount();
  });

  it('opens its object rows to what each status was read from', async() => {
    const { w } = await mountControls({ params: { id: 'C01' } });
    const obj = w.find('[data-testid="ag-obj-sample-guardrails"]');

    expect(obj.find('button').attributes('aria-expanded')).toBe('false');
    await obj.find('button').trigger('click');
    expect(obj.find('button').attributes('aria-expanded')).toBe('true');
    expect(obj.text()).toContain('Accepted');
    expect(obj.text()).toContain('synced commit');
    w.unmount();
  });
});

describe('Peek layout', () => {
  it('below 1000px it is a dialog sheet; Esc closes it and focus returns to the list', async() => {
    const { w, $route } = await mountControls({ params: { id: 'C04' }, width: 800 });
    const peek = w.find('[data-testid="ag-peek"]');

    expect(peek.attributes('role')).toBe('dialog');
    expect(peek.attributes('aria-modal')).toBe('true');
    expect(w.find('[data-testid="ag-peek-back"]').exists()).toBe(true);
    key('Escape');
    await flush();
    expect($route.params.id).toBeUndefined();
    expect(document.activeElement?.getAttribute('role')).toBe('listbox');
    expect(w.find('[aria-selected="true"]').attributes('data-testid')).toBe('ag-row-C04');
    w.unmount();
  });

  it('holds Tab inside the sheet', async() => {
    const { w } = await mountControls({ params: { id: 'C04' }, width: 800 });
    const peek = w.find('[data-testid="ag-peek"]');
    const focusables = peek.element.querySelectorAll<HTMLElement>('button, a[href], summary');
    const last = focusables[focusables.length - 1];

    last.focus();
    await peek.trigger('keydown', { key: 'Tab' });
    expect(document.activeElement).toBe(focusables[0]);
    w.unmount();
  });

  it('at 1000px and up it is a column beside the list, not a dialog', async() => {
    const { w } = await mountControls({ params: { id: 'C04' }, width: 1280 });

    await flush();
    const peek = w.find('[data-testid="ag-peek"]');

    expect(peek.element.tagName).toBe('ASIDE');
    expect(peek.attributes('role')).toBeUndefined();
    expect(w.find('.ag-body').classes()).toContain('ag-body-wide');
    w.unmount();
  });

  it('?fix= opens the peek on How to fix', async() => {
    const scrolled = jest.fn();

    (HTMLElement.prototype as any).scrollIntoView = scrolled;
    const { w } = await mountControls({ params: { id: 'C04' }, query: { fix: 'C04' } });

    await flush();
    expect(scrolled).toHaveBeenCalled();
    expect(document.activeElement?.textContent?.trim()).toBe('How to fix');
    w.unmount();
  });

  it('Ask Liz shows only when Liz is installed, and passes the control as context', async() => {
    const without = await mountControls({ params: { id: 'C04' } });

    expect(without.w.find('[data-testid="ag-ask-liz"]').exists()).toBe(false);
    without.w.unmount();
    const store = makeStore({ liz: true });
    const { w } = await mountControls({ params: { id: 'C04' }, store });

    await w.find('[data-testid="ag-ask-liz"]').trigger('click');
    await flush();
    expect(store.calls.find((c: any) => c[1] === 'ui-context/add')[2]).toMatchObject({ valueLabel: 'Control-C04' });
    expect(store.calls.some((c: any) => c[1] === 'rancher-ai-ui/input/text')).toBe(true);
    w.unmount();
    expect(store.calls.some((c: any) => c[1] === 'ui-context/remove')).toBe(true);
  });
});
