/**
 * 0.4.0 Factory page: the change map parser, the nine station readings, the
 * lane each card sits in, the links out, and the two D-79 fixes (map types
 * filtered to the generator's allowlist; the product on `local` only).
 */
import { mount } from '@vue/test-utils';
import Factory from '../pages/Factory.vue';
import { aegisState, getters as aegisGetters, mutations } from '../store/aegis';
import { buildFixtures } from '../utils/fixtures';
import {
  byLane, changeLinks, factoryCards, FactoryLive, laneOf, parseFactory, previewBundle, readStations, rowsCiting, SAMPLE_FACTORY, STATIONS
} from '../utils/factory';
import { resolveAll, resolveRow, SAMPLE_CONTROLS, typesIn } from '../utils/ledger';
import {
  ControlsDoc, FACTORY, FactoryChange, FactoryDoc, KObj, MAP_TYPES, TYPES
} from '../types';
import { COPY } from '../utils/copy';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const controlsLib = require('../../../scripts/controls-lib');

const fx = buildFixtures();
const rows = resolveAll(SAMPLE_CONTROLS, (t) => fx[t] || [], () => 'ready');

function live(over: Partial<FactoryLive> = {}): FactoryLive {
  return {
    gitRepos:     fx[TYPES.GIT_REPO],
    gitRepoState: 'ready',
    bundles:      fx[TYPES.BUNDLE],
    bundleState:  'ready',
    clusters:     fx[TYPES.K3K_CLUSTER],
    clusterState: 'ready',
    rows,
    now:          Date.parse('2026-06-01T00:00:00Z'),
    ...over,
  };
}

const change = (id: string): FactoryChange => SAMPLE_FACTORY.changes.find((c) => c.id === id) as FactoryChange;
const at = (id: string, station: string, l = live()) => readStations(change(id), SAMPLE_FACTORY, l).find((r) => r.station === station)!;

describe('change map', () => {
  it('parses the sample and keeps an empty list valid', () => {
    expect(parseFactory(JSON.stringify(SAMPLE_FACTORY))?.changes).toHaveLength(9);
    expect(parseFactory(JSON.stringify({ ...SAMPLE_FACTORY, changes: [] }))?.changes).toEqual([]);
  });

  it('refuses a map this version cannot read rather than guessing', () => {
    expect(parseFactory('')).toBeNull();
    expect(parseFactory('{nope')).toBeNull();
    expect(parseFactory(JSON.stringify({ ...SAMPLE_FACTORY, source: { ...SAMPLE_FACTORY.source, commit: 'main' } }))).toBeNull();
    expect(parseFactory(JSON.stringify({ ...SAMPLE_FACTORY, changes: [{ ...SAMPLE_FACTORY.changes[0], status: 'shipped' }] }))).toBeNull();
    expect(parseFactory(JSON.stringify({ ...SAMPLE_FACTORY, changes: [{ ...SAMPLE_FACTORY.changes[0], id: 'Bad Id' }] }))).toBeNull();
  });

  it('drops an observability link that is not plain https', () => {
    const bad = parseFactory(JSON.stringify({ ...SAMPLE_FACTORY, links: { observability: 'javascript:alert(1)' } }));

    expect(bad?.links.observability).toBeNull();
  });

  it('is synthetic: example hosts and sample names only (the repo is public, D-79)', () => {
    const text = JSON.stringify(SAMPLE_FACTORY);

    expect(SAMPLE_FACTORY.source.repo).toBe('example/sample-lab');
    expect(SAMPLE_FACTORY.links.observability).toMatch(/^https:\/\/[a-z.]*example\.com/);
    expect(text).not.toMatch(/aegisdesigns|r620|team-a|Aegis-Designs/);
  });
});

describe('station readings', () => {
  it('reads all nine stations, in order, for every sample change', () => {
    SAMPLE_FACTORY.changes.forEach((c) => {
      expect(readStations(c, SAMPLE_FACTORY, live()).map((r) => r.station)).toEqual([...STATIONS]);
    });
  });

  it('intake and plan come from Git: the issue and the record', () => {
    expect(at('demo-101', 'intake')).toMatchObject({ tone: 'info', text: COPY.factory.read.noIssue });
    expect(at('demo-102', 'intake')).toMatchObject({ tone: 'ok', text: 'issue #12' });
    expect(at('demo-102', 'plan').text).toBe(`record in Git @${ SAMPLE_FACTORY.source.commit.slice(0, 7) }`);
  });

  it('build reads the status field, never live', () => {
    expect(at('demo-103', 'build')).toMatchObject({ tone: 'warn', live: false });
    expect(at('demo-101', 'build').tone).toBe('info');
    expect(at('demo-106', 'build').tone).toBe('ok');
  });

  it('test reads the preview bundle: Ready, not Ready, none asked for', () => {
    expect(at('demo-104', 'test')).toMatchObject({
      tone: 'ok', live: true, text: COPY.factory.read.previewReady
    });
    expect(at('demo-105', 'test')).toMatchObject({ tone: 'warn', live: true });
    expect(at('demo-101', 'test')).toMatchObject({ tone: 'info', text: COPY.factory.read.noPreview });
  });

  it('test stays grey without the preview GitRepo, and when the type is not in the cluster', () => {
    const noRepo = live({ gitRepos: fx[TYPES.GIT_REPO].filter((g) => g.metadata.name !== FACTORY.previewRepo) });

    expect(at('demo-104', 'test', noRepo)).toMatchObject({ tone: 'none', text: COPY.factory.read.noPreviewRepo });
    expect(at('demo-104', 'test', live({ gitRepoState: 'missing', gitRepos: null })).tone).toBe('none');
    expect(at('demo-104', 'test', live({ gitRepoState: 'loading' })).tone).toBe('none');
  });

  it('test turns red when a preview outlives its expiry', () => {
    expect(at('demo-104', 'test', live({ now: Date.parse('2099-02-01T00:00:00Z') }))).toMatchObject({ tone: 'error', text: COPY.factory.read.expired });
  });

  it('secure and govern read the Ledger rows that cite the change\'s gates', () => {
    const s = at('demo-104', 'secure');

    expect(s.live).toBe(true);
    expect(s.rowIds).toEqual(['C04', 'C16']);
    expect(s.facts.length).toBeGreaterThan(0);
    expect(at('demo-104', 'govern').rowIds).toEqual(['C04', 'C16']);
    expect(at('demo-101', 'secure')).toMatchObject({ tone: 'none', text: COPY.factory.read.noGates });
    expect(at('demo-104', 'secure', live({ rows: null }))).toMatchObject({ tone: 'none', text: COPY.factory.read.noLedger });
  });

  it('secure is grey when the cited rows hold no admission or runtime object', () => {
    // SAMPLE-12 is a k3k-only row in the sample map.
    const c = { ...change('demo-108'), gates: ['SAMPLE-12'] };

    expect(readStations(c, SAMPLE_FACTORY, live())[4]).toMatchObject({ station: 'secure', tone: 'none' });
  });

  it('a grey object in a cited row keeps govern grey: grey never turns green', () => {
    const fewer: Record<string, KObj[]> = { ...fx, [TYPES.CAP]: fx[TYPES.CAP].slice(1) };
    const grey = resolveAll(SAMPLE_CONTROLS, (t) => fewer[t] || [], () => 'ready');

    expect(at('demo-104', 'govern', live({ rows: grey })).tone).toBe('none');
  });

  it('release reads the downstream GitRepos once a change is released', () => {
    expect(at('demo-108', 'release')).toMatchObject({ tone: 'ok', live: true });
    expect(at('demo-104', 'release')).toMatchObject({ tone: 'info', live: false });
  });

  it('operate reads the tenant\'s virtual cluster, blue until something of the change runs', () => {
    expect(at('demo-108', 'operate')).toMatchObject({ tone: 'ok', live: true });
    expect(at('demo-101', 'operate').tone).toBe('info');
    expect(at('demo-108', 'operate', live({ clusters: [] }))).toMatchObject({ tone: 'none' });
  });
});

describe('lanes', () => {
  it('puts each sample change where its status and live readings say', () => {
    const lanes = byLane(factoryCards(SAMPLE_FACTORY, live()));

    expect(Object.fromEntries(STATIONS.map((s) => [s, lanes[s].map((c) => c.change.id)]))).toEqual({
      intake:  ['demo-101'],
      plan:    ['demo-102'],
      build:   ['demo-103'],
      test:    ['demo-105'],
      secure:  ['demo-104'],
      review:  ['demo-106'],
      release: ['demo-107'],
      operate: ['demo-108'],
      govern:  ['demo-109'],
    });
  });

  it('a preview stays in Test until its bundle reads Ready', () => {
    const noBundles = live({ bundles: fx[TYPES.BUNDLE].filter((b) => b.metadata.namespace !== FACTORY.workspace) });
    const c = change('demo-104');

    expect(laneOf(c, readStations(c, SAMPLE_FACTORY, noBundles))).toBe('test');
  });

  it('a released change moves to Operate once its preview bundle is gone', () => {
    const c = change('demo-107');
    const gone = live({ bundles: fx[TYPES.BUNDLE].filter((b) => !b.metadata.name.endsWith('demo-107')) });

    expect(laneOf(c, readStations(c, SAMPLE_FACTORY, live()))).toBe('release');
    expect(laneOf(c, readStations(c, SAMPLE_FACTORY, gone))).toBe('operate');
  });

  it('finds the preview bundle by workspace, repo label and path suffix only', () => {
    const b = (name: string, ns: string, repo: string): KObj => ({
      metadata: {
        name, namespace: ns, labels: { 'fleet.cattle.io/repo-name': repo }
      }
    });

    expect(previewBundle([b('factory-previews-factory-previews-a-1', 'fleet-default', 'factory-previews')], 'a-1')).toBeTruthy();
    expect(previewBundle([b('factory-previews-factory-previews-a-1', 'fleet-local', 'factory-previews')], 'a-1')).toBeUndefined();
    expect(previewBundle([b('factory-previews-factory-previews-a-1', 'fleet-default', 'other')], 'a-1')).toBeUndefined();
    expect(previewBundle([b('factory-previews-factory-previews-ba-1', 'fleet-default', 'factory-previews')], 'a-1')).toBeUndefined();
    // A fleet.yaml `name:` replaces the generated name (Fleet v0.16.4 bundlereader).
    expect(previewBundle([b('factory-preview-a-1', 'fleet-default', 'factory-previews')], 'a-1')).toBeTruthy();
    expect(previewBundle([b('factory-preview-ba-1', 'fleet-default', 'factory-previews')], 'a-1')).toBeUndefined();
    expect(previewBundle([b('factory-preview-a-1', 'fleet-default', 'other')], 'a-1')).toBeUndefined();
  });

  it('rowsCiting matches a gate named in a row, its gate info or its remedy', () => {
    expect(rowsCiting(rows, ['SAMPLE-04']).map((r) => r.row.id)).toEqual(['C04']);
    expect(rowsCiting(rows, [])).toEqual([]);
    expect(rowsCiting(null, ['SAMPLE-04'])).toEqual([]);
  });
});

describe('links out', () => {
  it('are plain GitHub and SUSE Observability links at the map commit', () => {
    const l = changeLinks(change('demo-104'), SAMPLE_FACTORY);

    expect(l.spec).toBe(`https://github.com/example/sample-lab/blob/${ SAMPLE_FACTORY.source.commit }/factory/changes/demo-104/spec.md`);
    expect(l.pulls).toBe('https://github.com/example/sample-lab/pulls?q=is%3Apr%20head%3Afactory%2Fdemo-104');
    expect(l.issue).toBe('https://github.com/example/sample-lab/issues/14');
    expect(l.observability).toBe('https://example.com/observability');
    expect(changeLinks(change('demo-101'), SAMPLE_FACTORY).issue).toBeNull();
  });

  it('give no GitHub link for a repo name that is not owner/name', () => {
    const doc: FactoryDoc = { ...SAMPLE_FACTORY, source: { ...SAMPLE_FACTORY.source, repo: 'not a repo' } };

    expect(changeLinks(change('demo-104'), doc).pulls).toBeNull();
  });
});

describe('D-79 owed fixes', () => {
  it('the allowlist equals the generator\'s TRACKED_KINDS', () => {
    expect([...MAP_TYPES].sort()).toEqual([...Object.values(controlsLib.TRACKED_KINDS) as string[]].sort());
  });

  it('a map that names Secret never makes the extension list Secrets', () => {
    const doc: ControlsDoc = JSON.parse(JSON.stringify(SAMPLE_CONTROLS));

    doc.rows[0].objects.push({
      type: 'secret', kind: 'Secret', name: 'sample', namespace: 'default', file: 'x.yaml'
    });
    expect(typesIn(doc)).not.toContain('secret');
    const list = jest.fn(() => [] as KObj[]);
    const r = resolveRow(doc.rows[0], list, () => 'ready');

    expect(list).not.toHaveBeenCalledWith('secret');
    expect(r.objects.find((o) => o.ref.type === 'secret')?.chip).toMatchObject({ tone: 'none', missing: 'type' });
    expect(r.tone).toBe('none');
  });

  it('the product registers with a local-only getter, and the getter is true on local only', () => {
    const calls: any = {};
    const dsl = new Proxy({}, { get: (_, k: string) => (arg: any) => (calls[k] = calls[k] || []).push(arg) });
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const product = require('../product');

    product.init({ DSL: () => dsl }, {});
    expect(calls.product[0].ifGetter).toBe('aegis/onLocalCluster');
    // 0.5.0: Controls only; the Software Factory page is hidden until its lab data exists (C1).
    expect(calls.virtualType.map((v: any) => v.name)).toEqual(['controls']);
    const g = (aegisGetters as any).onLocalCluster;

    expect(g(aegisState(), {}, {}, { clusterId: 'local' })).toBe(true);
    expect(g(aegisState(), {}, {}, { clusterId: 'c-m-abc123' })).toBe(false);
    expect(g(aegisState(), {}, {}, {})).toBe(false);
  });
});

function makeStore({ fixtures = true, map = null as FactoryDoc | null } = {}) {
  const state = aegisState();

  if (fixtures) {
    mutations.setFixtureMode(state, true);
  }
  const g: Record<string, any> = {};

  for (const [k, fn] of Object.entries(aegisGetters)) {
    Object.defineProperty(g, `aegis/${ k }`, { get: () => (fn as any)(state) });
  }
  g['cluster/all'] = () => [];
  g['cluster/byId'] = (t: string, id: string) => (map && t === 'configmap' && id === 'cattle-ui-plugin-system/aegis-factory-changes' ? { metadata: { uid: 'f-1', resourceVersion: '1' }, data: { 'changes.json': JSON.stringify(map) } } : undefined);
  if (map) {
    state.factoryState = 'ready';
  }

  return {
    state, getters: g, dispatch: jest.fn().mockResolvedValue(undefined), commit: jest.fn()
  };
}

function mountFactory(store: any, cluster = 'local') {
  return mount(Factory, {
    global: {
      mocks: {
        $store: store, $route: { params: { cluster }, query: {} }, $router: { replace: jest.fn() }
      },
      stubs: { 'router-link': { props: ['to'], template: '<a class="rl" :data-row="to.params.id"><slot /></a>' } },
    },
  });
}

describe('Factory page', () => {
  it('shows nine lanes, a card per change and the two planned boxes', () => {
    const store = makeStore();
    const w = mountFactory(store);

    expect(store.dispatch).toHaveBeenCalledWith('aegis/prefetch', expect.objectContaining({
      controls: true, factory: true, allowFixtureSwitch: true
    }));
    expect(w.findAll('[data-testid^="aegis-fx-lane-"]').map((l) => l.attributes('data-testid'))).toEqual(STATIONS.map((s) => `aegis-fx-lane-${ s }`));
    expect(w.findAll('[data-testid^="aegis-fx-card-"]')).toHaveLength(9);
    expect(w.find('[data-testid="aegis-fx-lane-secure"]').text()).toContain('demo-104');
    expect(w.find('[data-testid="aegis-fx-planned-build"]').text()).toContain('Build and sign image');
    expect(w.find('[data-testid="aegis-fx-planned-test"]').text()).toContain('In-cluster CI');
    expect(w.find('[data-testid="aegis-fixture-banner"]').exists()).toBe(true);
    w.unmount();
  });

  it('opens a card to its readings and links, the controls included', async() => {
    const w = mountFactory(makeStore());
    const card = w.find('[data-testid="aegis-fx-card-demo-104"]');

    await card.find('button').trigger('click');
    expect(card.find('button').attributes('aria-expanded')).toBe('true');
    expect(card.findAll('[data-testid^="aegis-fx-reading-"]')).toHaveLength(9);
    expect(card.find('[data-testid="aegis-fx-pr"]').attributes('href')).toContain('head%3Afactory%2Fdemo-104');
    expect(card.find('[data-testid="aegis-fx-obs"]').attributes('href')).toBe('https://example.com/observability');
    expect(card.findAll('.rl').map((a) => a.attributes('data-row'))).toEqual(['C04', 'C16']);
    w.unmount();
  });

  it('without a change map it shows a notice and nothing else', () => {
    const w = mountFactory(makeStore({ fixtures: false }));

    expect(w.find('[data-testid="aegis-fx-nomap"]').text()).toContain('Reading the change map');
    expect(w.find('[data-testid="aegis-fx-board"]').exists()).toBe(false);
    w.unmount();
  });

  it('reads a live change map with no changes as an empty board, and says when not on local', () => {
    const w = mountFactory(makeStore({ fixtures: false, map: { ...SAMPLE_FACTORY, changes: [] } }), 'c-m-abc123');

    expect(w.find('[data-testid="aegis-fx-empty"]').exists()).toBe(true);
    expect(w.find('[data-testid="aegis-fx-notlocal"]').exists()).toBe(true);
    expect(w.findAll('[data-testid^="aegis-fx-card-"]')).toHaveLength(0);
    w.unmount();
  });
});
