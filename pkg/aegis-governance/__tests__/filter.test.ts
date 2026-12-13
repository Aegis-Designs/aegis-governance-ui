/**
 * The one filter line (0.5.0): toggles with aria-pressed, the text box, a
 * live count, and both values kept in the URL. Replaces layout.test.ts's tone,
 * layer and gap filter checks (0.4.0).
 */
import { mount } from '@vue/test-utils';
import StatusFilter from '../components/StatusFilter.vue';
import { filterFromQuery, filterToQuery } from '../utils/rank';
import { flush, key, mountControls } from './harness';

describe('filter query', () => {
  it('round-trips through the URL and drops what it does not know', () => {
    const f = filterFromQuery({
      status: 'gap', q: 'tenant', tone: 'ok', layer: 'k3k'
    });

    expect(f).toEqual({ status: 'gap', q: 'tenant' });
    expect(filterToQuery(f)).toEqual({ status: 'gap', q: 'tenant' });
    expect(filterFromQuery({ status: 'nonsense' })).toEqual({ status: null, q: '' });
    expect(filterToQuery({ status: null, q: '' })).toEqual({ status: undefined, q: undefined });
  });
});

describe('StatusFilter', () => {
  const counts = {
    failing: 0, settling: 3, nodata: 2, gap: 5, inforce: 4, set: 2
  };

  it('shows a toggle per non-empty group, with aria-pressed on the chosen one', () => {
    const w = mount(StatusFilter, {
      props: {
        counts, total: 16, shown: 5, status: 'gap'
      }
    });
    const toggles = w.findAll('button');

    expect(toggles.map((b) => b.text())).toEqual(['All 16', 'Settling 3', 'No data 2', 'Open gaps 5', 'In force 4', 'Set in Git 2']);
    expect(w.find('[data-testid="ag-toggle-gap"]').attributes('aria-pressed')).toBe('true');
    expect(w.find('[data-testid="ag-toggle-all"]').attributes('aria-pressed')).toBe('false');
    expect(w.find('[data-testid="ag-filter-count"]').attributes('aria-live')).toBe('polite');
    expect(w.find('[data-testid="ag-filter-count"]').text()).toBe('5 of 16');
  });

  it('a pressed toggle clears the filter on a second press', async() => {
    const w = mount(StatusFilter, {
      props: {
        counts, total: 16, shown: 5, status: 'gap'
      }
    });

    await w.find('[data-testid="ag-toggle-gap"]').trigger('click');
    await w.find('[data-testid="ag-toggle-nodata"]').trigger('click');
    expect(w.emitted('status')).toEqual([[null], ['nodata']]);
  });
});

describe('filter on the page', () => {
  it('a toggle writes ?status= and the list and the count follow', async() => {
    const { w, $route } = await mountControls();

    await w.find('[data-testid="ag-toggle-nodata"]').trigger('click');
    await flush();
    expect($route.query.status).toBe('nodata');
    expect(w.findAll('[role="option"]').map((o) => o.attributes('data-testid'))).toEqual(['ag-row-C09', 'ag-row-C11']);
    expect(w.find('[data-testid="ag-filter-count"]').text()).toBe('2 of 16');
  });

  it('the text box writes ?q= and matches names, ids and object names', async() => {
    const { w, $route } = await mountControls();

    await w.find('[data-testid="ag-filter-input"]').setValue('tenant');
    await flush();
    expect($route.query.q).toBe('tenant');
    expect(w.findAll('[role="option"]').map((o) => o.attributes('data-testid'))).toContain('ag-row-C12');
    await w.find('[data-testid="ag-filter-input"]').setValue('c04');
    await flush();
    expect(w.findAll('[role="option"]').map((o) => o.attributes('data-testid'))).toEqual(['ag-row-C04']);
  });

  it('a URL with a filter lands on the same list after a reload', async() => {
    const { w } = await mountControls({ query: { status: 'settling' } });

    expect(w.findAll('[role="option"]')).toHaveLength(3);
    expect(w.find('[data-testid="ag-toggle-settling"]').attributes('aria-pressed')).toBe('true');
  });

  it('says when nothing matches and offers to clear', async() => {
    const { w, $route } = await mountControls({ query: { q: 'nothing-matches-this' } });

    expect(w.find('[data-testid="ag-nomatch"]').text()).toContain('No control matches.');
    await w.find('[data-testid="ag-nomatch"] button').trigger('click');
    await flush();
    expect($route.query).toEqual({});
  });

  it('"/" focuses the filter box', async() => {
    const { w } = await mountControls();

    key('/');
    expect(document.activeElement).toBe(w.find('[data-testid="ag-filter-input"]').element);
  });
});
