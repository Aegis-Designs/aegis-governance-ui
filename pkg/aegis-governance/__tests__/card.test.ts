/**
 * The dashboard card and the drift line (0.5.0). The card keeps the ring
 * (0.2.0's PostureRing, folded in), says "n of m in force" in its middle, and
 * replaces the legend and the 16 dot links with the most pressing line and one
 * link. The drift line replaces 0.4.0's session strip with one muted line.
 *
 * Replaces the card, ring and session strip checks of components.test.ts and
 * layout.test.ts (0.4.0).
 */
import { mount } from '@vue/test-utils';
import DashboardCard from '../components/DashboardCard.vue';
import DriftLine from '../components/DriftLine.vue';
import { driftLine, stories } from '../utils/driftline';
import { buildFixtures } from '../utils/fixtures';
import { makeStore, STUBS } from './harness';
import { TimelineEvent, TYPES } from '../types';

const mountCard = (store: any) => mount(DashboardCard, { global: { mocks: { $store: store, $route: { params: { cluster: 'local' } } }, stubs: STUBS } });

describe('Dashboard card', () => {
  it('draws one ring segment per control, grey outlines when nothing was read, and never green on missing data', () => {
    const w = mountCard(makeStore({ fixtures: false, map: true }));
    const segs = w.findAll('[data-testid^="ag-seg-"]');

    expect(segs).toHaveLength(16);
    expect(segs.filter((s) => s.attributes('data-tone') === 'ok')).toHaveLength(0);
    expect(w.find('[data-testid="ag-ring-center"]').text()).toBe('0 of 16');
    expect(w.find('[data-testid="ag-ring"]').attributes('aria-label')).toBe('0 of 16 controls in force');
  });

  it('reads the live cluster, never sample data, and colours segments by status', () => {
    const fx = buildFixtures();
    const store = makeStore({
      fixtures: true, map: true, clusterAll: fx, typeState: Object.fromEntries(Object.keys(fx).map((t) => [t, 'ready']))
    });

    // Sample mode is on, but the card reads live: the same objects, here placed in the live store.
    (store.getters as any)['cluster/haveAll'] = () => true;
    const w = mountCard(store);
    const tones = w.findAll('[data-testid^="ag-seg-"]').map((s) => s.attributes('data-tone'));

    expect(tones).toHaveLength(16);
    expect(new Set(tones)).toEqual(new Set(['ok', 'info', 'warn', 'none']));
    expect(w.find('[data-testid="ag-ring-center"]').text()).toBe(`${ tones.filter((t) => t === 'ok').length } of 16`);
  });

  it('says the most pressing thing and offers one link, with no legend and no dot links', () => {
    const w = mountCard(makeStore({ fixtures: false, map: true }));

    expect(w.find('[data-testid="ag-pressing"]').text()).toContain('could not be read.');
    expect(w.findAll('[data-testid="ag-pressing"] button')).toHaveLength(0);
    expect(w.find('[data-testid="ag-card-open"]').text()).toContain('Open AI Governance');
    expect(JSON.parse(w.find('[data-testid="ag-card-open"]').attributes('data-to')!)).toMatchObject({ name: 'c-cluster-aegis-governance-controls', params: { product: 'aegis-governance' } });
    expect(w.findAll('[data-testid^="aegis-dot-"]')).toHaveLength(0);
  });

  it('says so when there is no map', () => {
    const w = mountCard(makeStore({ fixtures: false }));

    expect(w.find('[data-testid="aegis-card-nomap"]').exists()).toBe(true);
  });
});

const ev = (seq: number, at: number, kind: TimelineEvent['kind'], name: string, extra: Partial<TimelineEvent> = {}): TimelineEvent => ({
  seq, at, kind, type: TYPES.CAP, name, detail: '', ...extra
});

describe('drift line', () => {
  it('folds an edit and the restore after it into one story', () => {
    const s = stories([ev(1, 1000, 'edited', 'ai-no-privileged'), ev(2, 10000, 'restored', 'ai-no-privileged')]);

    expect(s.map((x) => x.text)).toEqual(['ai-no-privileged was edited outside Git. Fleet put it back 9s later.']);
  });

  it('shows the latest story, or how long nothing has changed', () => {
    expect(driftLine([], 0, 30_000).text).toBe('No change since you opened this page.');
    expect(driftLine([], 0, 4 * 60_000 + 5).text).toBe('No change in 4 minutes.');
    expect(driftLine([], 0, 60_000).text).toBe('No change in 1 minute.');
    const l = driftLine([
      ev(1, 1, 'edited', 'a'), ev(2, 2, 'restored', 'a'),
      ev(3, 3, 'commit', 'platform', { type: TYPES.GIT_REPO, commit: '3f2a9c1' }),
    ], 0, 10);

    expect(l.text).toBe('GitRepo platform moved to 3f2a9c1.');
    expect(l.all).toHaveLength(2);
  });

  it('names an edit still waiting for its restore, and objects that come and go', () => {
    expect(driftLine([ev(1, 1, 'edited', 'b')], 0, 2).text).toBe('b was edited outside Git.');
    expect(stories([ev(1, 1, 'added', 'c', { namespace: 'ns' }), ev(2, 2, 'removed', 'd')]).map((x) => x.text)).toEqual(['ns/c was added.', 'd was removed.']);
  });

  it('opens the rest with Show all, newest first, and offers the sample edit only with sample data', async() => {
    const events = [ev(1, 1000, 'edited', 'a'), ev(2, 2000, 'restored', 'a'), ev(3, 3000, 'added', 'b')];
    const w = mount(DriftLine, {
      props: {
        events, startedAt: 0, now: 5000, sample: true
      }
    });

    expect(w.find('[data-testid="ag-drift-text"]').text()).toBe('b was added.');
    expect(w.find('[data-testid="ag-drift-text"]').attributes('aria-live')).toBe('polite');
    expect(w.find('[data-testid="ag-drift-more"]').text()).toBe('Show all (2)');
    await w.find('[data-testid="ag-drift-more"]').trigger('click');
    expect(w.findAll('#ag-drift-all li span:last-child').map((li) => li.text())).toEqual(['b was added.', 'a was edited outside Git. Fleet put it back 1s later.']);
    await w.find('[data-testid="ag-simulate"]').trigger('click');
    expect(w.emitted('simulate')).toHaveLength(1);
    expect(mount(DriftLine, { props: { events, now: 1 } }).find('[data-testid="ag-simulate"]').exists()).toBe(false);
  });
});
