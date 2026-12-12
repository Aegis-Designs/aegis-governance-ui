/**
 * The Factory page (0.4.0): one card per change record, placed in the lane of
 * its current station, with nine station readings each.
 *
 * Two sources, never mixed up:
 * - The change map, ConfigMap aegis-factory-changes, made by
 *   scripts/gen-factory.js from factory/changes/<id>/change.yaml at one commit.
 *   It says what Git says: the record, its status field, its gates.
 * - Live objects through the Steve store, the same watches the Ledger uses:
 *   Fleet GitRepos and Bundles, k3k Clusters, and the control map's rows.
 *
 * A station that has nothing live to read says so and stays grey or blue. It
 * never turns green from the status field alone where a live object exists to
 * ask. Nothing here writes, and nothing reads a Secret, a log or a proxy.
 */
import {
  Chip, ControlsState, Fact, FACTORY, FACTORY_CONFIGMAP, FactoryChange, FactoryDoc, KObj, STORE, Tone, TypeState, TYPES
} from '../types';
import {
  condValue, findCondition, k3kClusterChip, rowTone, worst
} from './chip';
import { ResolvedRow } from './ledger';
import { layerOf } from './posture';
import { COPY } from './copy';
import sampleFactory from '../data/sample-factory.json';

export const FACTORY_ID = `${ FACTORY_CONFIGMAP.namespace }/${ FACTORY_CONFIGMAP.name }`;

/** Fixture mode only: made-up changes, example.com links, no lab content. */
export const SAMPLE_FACTORY = sampleFactory as unknown as FactoryDoc;

export const STATIONS = ['intake', 'plan', 'build', 'test', 'secure', 'review', 'release', 'operate', 'govern'] as const;
export type Station = typeof STATIONS[number];

const STATUSES = ['requested', 'planned', 'building', 'review', 'preview', 'released', 'closed', 'rejected'];

/** How far a status field says a change has come, on the station scale. */
const REACHED: Record<string, number> = {
  requested: 0, planned: 1, building: 2, preview: 3, review: 5, released: 6, closed: 8, rejected: 8
};

/**
 * Parse and check the ConfigMap's changes.json. Returns null for anything this
 * version cannot read, so a bad map shows a notice, not a guess. An empty list
 * of changes is valid: the lab may have no change records yet.
 */
export function parseFactory(text: unknown): FactoryDoc | null {
  if (typeof text !== 'string' || !text.trim()) {
    return null;
  }
  let doc: any;

  try {
    doc = JSON.parse(text);
  } catch (e) {
    return null;
  }
  const okChange = (c: any) => c && typeof c.id === 'string' && /^[a-z0-9]([a-z0-9-]{0,30}[a-z0-9])?$/.test(c.id) &&
    typeof c.title === 'string' && STATUSES.includes(c.status) && typeof c.tenant === 'string' &&
    Number.isInteger(c.issue) && Array.isArray(c.gates) && c.gates.every((g: any) => typeof g === 'string') &&
    (c.preview === null || (c.preview && typeof c.preview.namespace === 'string' && typeof c.preview.expiresAt === 'string')) &&
    c.files && typeof c.files.record === 'string';

  if (!doc || !doc.source || !/^[0-9a-f]{40}$/.test(doc.source.commit || '') || !Array.isArray(doc.changes) || !doc.changes.every(okChange)) {
    return null;
  }
  const obs = doc.links?.observability;

  return {
    ...doc,
    links: { observability: typeof obs === 'string' && /^https:\/\/[^\s/]+(\/\S*)?$/.test(obs) ? obs : null },
  } as FactoryDoc;
}

const parsed: { key: string; doc: FactoryDoc | null } = { key: '', doc: null };

export function factoryFromConfigMap(cm: KObj | undefined): FactoryDoc | null {
  if (!cm) {
    return null;
  }
  const key = `${ cm.metadata?.uid }:${ cm.metadata?.resourceVersion }`;

  if (parsed.key !== key) {
    parsed.key = key;
    parsed.doc = parseFactory((cm as any).data?.[FACTORY_CONFIGMAP.key]);
  }

  return parsed.doc;
}

export interface FactoryStatus {
  doc: FactoryDoc | null;
  state: ControlsState | undefined;
}

/** The change map and how it loaded; the bundled sample in fixture mode. */
export function factoryFor(store: any): FactoryStatus {
  if (store.getters[`${ STORE }/isFixtureMode`]) {
    return { doc: SAMPLE_FACTORY, state: 'ready' };
  }
  const st: ControlsState | undefined = store.getters[`${ STORE }/factoryLoadState`];

  if (st !== 'ready') {
    return { doc: null, state: st };
  }
  const byId = store.getters['cluster/byId'];
  const cm = typeof byId === 'function' ? byId(TYPES.CONFIGMAP, FACTORY_ID) : undefined;

  if (!cm) {
    return { doc: null, state: 'missing' };
  }
  const doc = factoryFromConfigMap(cm);

  return { doc, state: doc ? 'ready' : 'invalid' };
}

/* ---------- live context ---------- */

export interface FactoryLive {
  gitRepos: KObj[] | null;
  gitRepoState: TypeState | undefined;
  bundles: KObj[] | null;
  bundleState: TypeState | undefined;
  clusters: KObj[] | null;
  clusterState: TypeState | undefined;
  /** The Ledger's rows, resolved live, or null when the control map is not read. */
  rows: ResolvedRow[] | null;
  now: number;
}

export interface StationReading {
  station: Station;
  tone: Tone;
  text: string;
  facts: Fact[];
  /** True when a live object was read for this station. */
  live: boolean;
  /** Ledger rows behind the reading (secure and govern). */
  rowIds?: string[];
}

function reading(station: Station, tone: Tone, text: string, facts: Fact[] = [], live = false): StationReading {
  return {
    station, tone, text, facts, live
  };
}

function typeGone(st: TypeState | undefined): boolean {
  return st === 'missing' || st === 'error';
}

/** The preview GitRepo in the downstream workspace, if it exists. */
export function previewRepo(gitRepos: KObj[] | null): KObj | undefined {
  return (gitRepos || []).find((g) => g.metadata?.namespace === FACTORY.workspace && g.metadata?.name === FACTORY.previewRepo);
}

/**
 * The bundle Fleet makes for factory/previews/<id>/. A `name:` in the preview's
 * fleet.yaml replaces the bundle name outright (Fleet v0.16.4
 * internal/bundlereader/read.go), so a preview that sets
 * `name: factory-preview-<id>` gets exactly that name. Without one, Fleet names
 * the bundle after its GitRepo and path, with "/" turned into "-", so the name
 * ends in "factory-previews-<id>". Either way the repo-name label is the GitRepo.
 * UNVERIFIED on the lab: no preview GitRepo exists yet (D-84, planned).
 */
export function previewBundle(bundles: KObj[] | null, id: string): KObj | undefined {
  return (bundles || []).find((b) => {
    const name = b.metadata?.name || '';

    return b.metadata?.namespace === FACTORY.workspace &&
      b.metadata?.labels?.['fleet.cattle.io/repo-name'] === FACTORY.previewRepo &&
      (name === `${ FACTORY.previewBundlePrefix }${ id }` || name.endsWith(`factory-previews-${ id }`));
  });
}

function readyOf(o: KObj | undefined): boolean | undefined {
  return condValue(findCondition(o?.status?.conditions, 'Ready'));
}

/** Rows of the control map that cite any of the change's gates. */
export function rowsCiting(rows: ResolvedRow[] | null, gates: string[]): ResolvedRow[] {
  if (!rows || !gates.length) {
    return [];
  }

  return rows.filter((r) => r.row.gates.some((g) => gates.includes(g)) ||
    Object.keys(r.row.gateInfo || {}).some((g) => gates.includes(g)) ||
    (r.row.remedy?.proof || []).some((g) => gates.includes(g)));
}

const ADMISSION_LAYERS = ['kubewarden', 'neuvector', 'agentgateway'];

/* ---------- the nine stations ---------- */

function intake(c: FactoryChange): StationReading {
  return c.issue > 0 ? reading('intake', 'ok', COPY.factory.read.issue(c.issue)) : reading('intake', 'info', COPY.factory.read.noIssue);
}

function plan(c: FactoryChange, doc: FactoryDoc): StationReading {
  return reading('plan', 'ok', COPY.factory.read.record(doc.source.commit.slice(0, 7)), [
    { label: COPY.factory.fact.record, value: c.files.record },
    ...(c.files.spec ? [{ label: COPY.factory.fact.spec, value: c.files.spec }] : []),
  ]);
}

function build(c: FactoryChange, at: number): StationReading {
  if (c.status === 'rejected') {
    return reading('build', 'none', COPY.factory.read.rejected);
  }
  if (c.status === 'building') {
    return reading('build', 'warn', COPY.factory.read.building, [{ label: COPY.factory.fact.branch, value: c.branch }]);
  }

  return at > REACHED.building ? reading('build', 'ok', COPY.factory.read.handedOver, [{ label: COPY.factory.fact.branch, value: c.branch }]) : reading('build', 'info', COPY.factory.read.notYet);
}

function test(c: FactoryChange, live: FactoryLive): StationReading {
  if (!c.preview) {
    return reading('test', 'info', COPY.factory.read.noPreview);
  }
  const facts: Fact[] = [
    { label: COPY.factory.fact.namespace, value: c.preview.namespace },
    { label: COPY.factory.fact.expires, value: c.preview.expiresAt },
  ];

  if (typeGone(live.gitRepoState)) {
    return reading('test', 'none', COPY.chip.typeMissing, facts);
  }
  if (live.gitRepoState !== 'ready') {
    return reading('test', 'none', COPY.factory.read.loading, facts);
  }
  const repo = previewRepo(live.gitRepos);

  if (!repo) {
    return reading('test', 'none', COPY.factory.read.noPreviewRepo, facts, true);
  }
  const b = live.bundleState === 'ready' ? previewBundle(live.bundles, c.id) : undefined;
  const expired = Date.parse(c.preview.expiresAt) <= live.now;

  if (!b) {
    if (typeGone(live.bundleState) || live.bundleState !== 'ready') {
      return reading('test', 'none', COPY.factory.read.loading, facts, true);
    }

    return c.status === 'preview' ? reading('test', 'warn', COPY.factory.read.noBundle, facts, true) : reading('test', 'info', COPY.factory.read.noBundleNow, facts, true);
  }
  const ready = readyOf(b);
  const commit = b.metadata?.labels?.['fleet.cattle.io/commit'];
  const bfacts = [...facts, { label: COPY.fact.bundle, value: b.metadata.name }, ...(commit ? [{ label: COPY.fact.commit, value: commit.slice(0, 7) }] : [])];

  if (expired) {
    return reading('test', 'error', COPY.factory.read.expired, bfacts, true);
  }
  if (ready === undefined) {
    return reading('test', 'none', COPY.chip.noStatus, bfacts, true);
  }

  return ready ? reading('test', 'ok', COPY.factory.read.previewReady, bfacts, true) : reading('test', 'warn', COPY.factory.read.previewNotReady, bfacts, true);
}

function secure(c: FactoryChange, live: FactoryLive): StationReading {
  if (!c.gates.length) {
    return reading('secure', 'none', COPY.factory.read.noGates);
  }
  if (!live.rows) {
    return reading('secure', 'none', COPY.factory.read.noLedger);
  }
  const rows = rowsCiting(live.rows, c.gates);
  const objects = rows.flatMap((r) => r.objects.filter((o) => ADMISSION_LAYERS.includes(layerOf(o.ref.type))));

  if (!objects.length) {
    return reading('secure', 'none', COPY.factory.read.noAdmissionRow(c.gates.join(', ')));
  }
  const tone = rowTone(objects.map((o) => o.chip));

  return {
    ...reading('secure', tone, COPY.factory.read.admission(objects.length, rows.length),
      objects.map((o) => ({
        label: `${ o.ref.kind } ${ o.ref.name }`, value: o.chip.text, tone: o.chip.tone
      })), true),
    rowIds: rows.map((r) => r.row.id),
  };
}

function review(c: FactoryChange, at: number): StationReading {
  if (c.status === 'rejected') {
    return reading('review', 'info', COPY.factory.read.rejected);
  }
  if (c.status === 'review') {
    return reading('review', 'warn', COPY.factory.read.inReview);
  }

  return at > REACHED.review ? reading('review', 'ok', COPY.factory.read.merged) : reading('review', 'info', COPY.factory.read.notYet);
}

function release(c: FactoryChange, at: number, live: FactoryLive): StationReading {
  if (at < REACHED.released || c.status === 'rejected') {
    return reading('release', 'info', COPY.factory.read.notYet);
  }
  if (typeGone(live.gitRepoState)) {
    return reading('release', 'none', COPY.chip.typeMissing);
  }
  if (live.gitRepoState !== 'ready') {
    return reading('release', 'none', COPY.factory.read.loading);
  }
  // The downstream workspace's GitRepos, the preview one aside: Fleet's own word on what it synced.
  const repos = (live.gitRepos || []).filter((g) => g.metadata?.namespace === FACTORY.workspace && g.metadata?.name !== FACTORY.previewRepo);

  if (!repos.length) {
    return reading('release', 'none', COPY.factory.read.noDownstream, [], true);
  }
  const tones: Tone[] = repos.map((g) => {
    const r = readyOf(g);

    return r === true ? 'ok' : r === false ? 'warn' : 'none';
  });
  const tone = tones.includes('none') ? 'none' : worst(tones);

  return reading('release', tone, COPY.factory.read.synced(repos.filter((g) => readyOf(g) === true).length, repos.length),
    repos.map((g) => ({
      label: `GitRepo ${ g.metadata.name }`,
      value: `${ readyOf(g) ? COPY.chip.ready : 'not Ready' }${ g.status?.commit ? ` @${ String(g.status.commit).slice(0, 7) }` : '' }`,
      tone:  readyOf(g) === true ? 'ok' : 'warn',
    })), true);
}

function operate(c: FactoryChange, at: number, live: FactoryLive): StationReading {
  if (typeGone(live.clusterState)) {
    return reading('operate', 'none', COPY.chip.typeMissing);
  }
  if (live.clusterState !== 'ready') {
    return reading('operate', 'none', COPY.factory.read.loading);
  }
  const cl = (live.clusters || []).find((k) => k.metadata?.name === c.tenant);

  if (!cl) {
    return reading('operate', 'none', COPY.factory.read.noTenant(c.tenant), [], true);
  }
  const chip: Chip = k3kClusterChip(cl);
  const facts = [{ label: COPY.factory.fact.tenant, value: `${ cl.metadata.namespace || '' }/${ cl.metadata.name }` }, ...chip.facts];

  // Before a preview or a release nothing of the change runs yet: the tenant reads blue at most.
  if (at < REACHED.preview || c.status === 'rejected') {
    return reading('operate', chip.tone === 'ok' ? 'info' : chip.tone, COPY.factory.read.tenantOnly(chip.text), facts, true);
  }

  return reading('operate', chip.tone, COPY.factory.read.tenant(chip.text), facts, true);
}

function govern(c: FactoryChange, live: FactoryLive): StationReading {
  if (!c.gates.length) {
    return reading('govern', 'none', COPY.factory.read.noGates);
  }
  if (!live.rows) {
    return reading('govern', 'none', COPY.factory.read.noLedger);
  }
  const rows = rowsCiting(live.rows, c.gates);

  if (!rows.length) {
    return reading('govern', 'none', COPY.factory.read.noRow(c.gates.join(', ')));
  }
  const tones = rows.map((r) => r.tone);
  const tone = tones.includes('none') ? 'none' : worst(tones);

  return {
    ...reading('govern', tone, COPY.factory.read.rows(rows.map((r) => r.row.id).join(', ')),
      rows.map((r) => ({
        label: r.row.id, value: COPY.posture.toneName[r.tone], tone: r.tone
      })), true),
    rowIds: rows.map((r) => r.row.id),
  };
}

export function readStations(c: FactoryChange, doc: FactoryDoc, live: FactoryLive): StationReading[] {
  const at = REACHED[c.status] ?? 0;

  return [
    intake(c), plan(c, doc), build(c, at), test(c, live), secure(c, live),
    review(c, at), release(c, at, live), operate(c, at, live), govern(c, live),
  ];
}

/**
 * The lane a card sits in. The status field gives the starting point; two
 * stations move it on live readings only:
 * - a preview whose bundle reads Ready moves from Test to Secure;
 * - a released change whose preview bundle still exists sits in Release
 *   (the teardown PR is owed); once the bundle is gone it moves to Operate.
 */
export function laneOf(c: FactoryChange, readings: StationReading[]): Station {
  const t = readings.find((r) => r.station === 'test');

  switch (c.status) {
  case 'requested':
    return 'intake';
  case 'planned':
    return 'plan';
  case 'building':
    return 'build';
  case 'preview':
    return t && t.live && t.tone === 'ok' ? 'secure' : 'test';
  case 'review':
    return 'review';
  case 'released':
    return t && t.live && t.facts.some((f) => f.label === COPY.fact.bundle) ? 'release' : 'operate';
  default:
    return 'govern';
  }
}

export interface FactoryCard {
  change: FactoryChange;
  lane: Station;
  readings: StationReading[];
}

export function factoryCards(doc: FactoryDoc, live: FactoryLive): FactoryCard[] {
  return doc.changes.map((change) => {
    const readings = readStations(change, doc, live);

    return {
      change, lane: laneOf(change, readings), readings
    };
  });
}

/* ---------- links (plain links a user must click; no API call) ---------- */

export interface ChangeLinks {
  spec: string | null;
  record: string | null;
  branch: string | null;
  pulls: string | null;
  issue: string | null;
  observability: string | null;
}

export function changeLinks(c: FactoryChange, doc: FactoryDoc): ChangeLinks {
  const repo = doc.source?.repo;
  const base = repo && /^[\w.-]+\/[\w.-]+$/.test(repo) ? `https://github.com/${ repo }` : null;
  const at = doc.source.commit;

  return {
    spec:          base && c.files.spec ? `${ base }/blob/${ at }/${ c.files.spec }` : null,
    record:        base ? `${ base }/blob/${ at }/${ c.files.record }` : null,
    branch:        base && c.branch ? `${ base }/tree/${ c.branch }` : null,
    pulls:         base && c.branch ? `${ base }/pulls?q=${ encodeURIComponent(`is:pr head:${ c.branch }`) }` : null,
    issue:         base && c.issue > 0 ? `${ base }/issues/${ c.issue }` : null,
    observability: doc.links?.observability || null,
  };
}

/** Cards per lane, in station order, each lane sorted by change id. */
export function byLane(cards: FactoryCard[]): Record<Station, FactoryCard[]> {
  const out = Object.fromEntries(STATIONS.map((s) => [s, [] as FactoryCard[]])) as Record<Station, FactoryCard[]>;

  cards.forEach((c) => out[c.lane].push(c));
  STATIONS.forEach((s) => out[s].sort((a, b) => a.change.id.localeCompare(b.change.id)));

  return out;
}

/** Types the Factory page lists live, on top of the control map's. */
export const FACTORY_TYPES = [TYPES.GIT_REPO, TYPES.BUNDLE, TYPES.K3K_CLUSTER];

