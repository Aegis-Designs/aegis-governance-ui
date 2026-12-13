/**
 * The Controls page list (0.5.0): groups worst first with empty ones hidden,
 * the most pressing line, j and k skipping filtered rows, aria-selected with
 * the accent class, and a click opening the peek.
 *
 * Replaces layout.test.ts's card and ring checks and components.test.ts's
 * Ledger page checks (0.4.0).
 */
import { flush, key, makeStore, mountControls } from './harness';

const rowIds = (w: any) => w.findAll('[role="option"]').map((o: any) => o.attributes('data-testid').replace('ag-row-', ''));
const groupKeys = (w: any) => w.findAll('[data-testid^="ag-group-"]').map((g: any) => g.attributes('data-testid').replace('ag-group-', ''));

describe('Controls list', () => {
  it('renders 16 rows from sample data, grouped worst first, empty groups hidden', async() => {
    const { w } = await mountControls();

    expect(w.findAll('[role="option"]')).toHaveLength(16);
    // The sample has nothing Failing, so that group is not drawn.
    expect(groupKeys(w)).toEqual(['settling', 'nodata', 'gap', 'inforce', 'set']);
    expect(w.find('[data-testid="ag-group-failing"]').exists()).toBe(false);
    // Needs triage leads the open gaps; the rest keep the map's order.
    expect(rowIds(w)).toEqual(['C06', 'C12', 'C14', 'C09', 'C11', 'C10', 'C03', 'C04', 'C07', 'C16', 'C01', 'C02', 'C08', 'C13', 'C05', 'C15']);
    w.unmount();
  });

  it('leads every row with a plain name and a status word, ids muted at the right', async() => {
    const { w } = await mountControls();
    const c01 = w.find('[data-testid="ag-row-C01"]');

    expect(c01.find('.ag-row-name').text()).toBe('Prompt injection');
    expect(c01.find('.ag-row-status').text()).toBe('In force');
    expect(c01.find('.ag-row-ids').text()).toBe('C01 · LLM01:2026');
    expect(c01.find('.ag-row-sentence').text()).toBe('1 of 3 objects in force. 2 set in Git.');
    expect(c01.find('[role="img"]').attributes('aria-label')).toBe('1 of 3 in force');
    w.unmount();
  });

  it('says the most pressing thing in one sentence with at most two buttons', async() => {
    const { w } = await mountControls();
    const p = w.find('[data-testid="ag-pressing"]');

    expect(p.text()).toContain('Unbounded consumption is settling.');
    expect(p.text()).toContain('1 of 8 objects is still applying.');
    expect(p.findAll('button').length).toBeLessThanOrEqual(2);
    w.unmount();
  });

  it('sets aria-selected and the accent class on the active row only', async() => {
    const { w } = await mountControls();
    const active = w.findAll('[aria-selected="true"]');

    expect(active).toHaveLength(1);
    expect(active[0].attributes('data-testid')).toBe('ag-row-C06');
    expect(active[0].classes()).toContain('ag-row-active');
    expect(w.find('[role="listbox"]').attributes('aria-activedescendant')).toBe('ag-opt-C06');
    w.unmount();
  });

  it('j and k move through visible rows only, skipping what the filter hides', async() => {
    const { w } = await mountControls({ query: { status: 'gap' } });

    expect(rowIds(w)).toEqual(['C10', 'C03', 'C04', 'C07', 'C16']);
    key('j');
    await flush();
    expect(w.find('[aria-selected="true"]').attributes('data-testid')).toBe('ag-row-C03');
    key('j');
    key('j');
    await flush();
    expect(w.find('[aria-selected="true"]').attributes('data-testid')).toBe('ag-row-C07');
    key('k');
    await flush();
    expect(w.find('[aria-selected="true"]').attributes('data-testid')).toBe('ag-row-C04');
    w.unmount();
  });

  it('a click on a row opens its peek through the path, not the query', async() => {
    const { w, $route } = await mountControls();

    await w.find('[data-testid="ag-row-C04"]').trigger('click');
    await flush();
    expect($route.params.id).toBe('C04');
    expect($route.query.row).toBeUndefined();
    expect(w.find('[data-testid="ag-peek-C04"]').exists()).toBe(true);
    w.unmount();
  });

  it('Enter opens the active row, Esc closes it and puts focus back on the list', async() => {
    const { w, $route } = await mountControls();

    key('Enter');
    await flush();
    expect($route.params.id).toBe('C06');
    key('Escape');
    await flush();
    expect($route.params.id).toBeUndefined();
    expect(document.activeElement?.getAttribute('role')).toBe('listbox');
    w.unmount();
  });

  it('with a live map but nothing loaded, every row reads No data and nothing is green', async() => {
    const { w } = await mountControls({ store: makeStore({ fixtures: false, map: true }) });
    const rows = w.findAll('[role="option"]');

    expect(rows).toHaveLength(16);
    // C07 has no cluster control by nature, so it is never No data.
    expect(rows.filter((r: any) => r.attributes('data-status') !== 'nodata').map((r: any) => r.attributes('data-testid'))).toEqual(['ag-row-C07']);
    expect(w.findAll('[data-status="inforce"]')).toHaveLength(0);
    w.unmount();
  });

  it('with no control map in the cluster, it says so and draws no list', async() => {
    const { w } = await mountControls({ store: makeStore({ fixtures: false }) });

    expect(w.find('[role="listbox"]').exists()).toBe(false);
    expect(w.find('[data-testid="ag-nomap"]').text()).toContain('Reading the control map');
    w.unmount();
  });

  it('shows the sample notice with a way back to live data, and the health line', async() => {
    const { w } = await mountControls();

    expect(w.find('[data-testid="ag-sample"]').text()).toContain('Sample data. Nothing here comes from your cluster.');
    expect(w.find('[data-testid="ag-use-live"]').exists()).toBe(true);
    expect(w.find('[data-testid="ag-health"]').text()).toBe('All 4 sources read');
    w.unmount();
  });

  it('the health line names a source it could not read', async() => {
    const store = makeStore({
      fixtures: false, map: true, typeState: { 'openreports.io.report': 'error' }
    });
    const { w } = await mountControls({ store });

    expect(w.find('[data-testid="ag-health"]').text()).toContain('1 source not read: openreports (could not list)');
    w.unmount();
  });
});

describe('local only (D-79)', () => {
  it('lists nothing when the page is opened on another cluster', async() => {
    const store = makeStore({ fixtures: false });
    const { w } = await mountControls({ store, params: { cluster: 'c-m-downstream' } });

    expect(w.find('[data-testid="ag-notlocal"]').exists()).toBe(true);
    expect(store.dispatch.mock.calls.filter((c: any[]) => c[0] === 'aegis/prefetch')).toEqual([]);
  });

  it('loads the map on the local cluster', async() => {
    const store = makeStore({ fixtures: false });

    await mountControls({ store });
    expect(store.dispatch.mock.calls.some((c: any[]) => c[0] === 'aegis/prefetch')).toBe(true);
  });
});
