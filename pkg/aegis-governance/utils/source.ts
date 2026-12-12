/**
 * The only place that reads objects. Everything goes through the Steve cluster
 * store (`cluster/all`, filled by `cluster/findAll` with its default watch), or
 * through the fixture set in fixture mode. No logs, no proxies, no Secrets, no
 * GitHub API, no backend of our own.
 */
import {
  ControlsDoc, ControlsState, CONTROLS_CONFIGMAP, KObj, STORE, TypeState, TYPES
} from '../types';
import { parseControls, SAMPLE_CONTROLS } from './ledger';

export const FIXTURE_QUERY = 'aegis-fixtures';
export const FIXTURE_STORAGE_KEY = 'aegis-governance.fixtures';

/** `?aegis-fixtures=1` in the URL, or localStorage `aegis-governance.fixtures` = "1". */
export function fixtureModeRequested(win: any = typeof window !== 'undefined' ? window : undefined): boolean {
  if (!win) {
    return false;
  }
  try {
    const q = new URLSearchParams(win.location?.search || '').get(FIXTURE_QUERY);

    if (q === '1') {
      win.localStorage?.setItem(FIXTURE_STORAGE_KEY, '1');

      return true;
    }
    if (q === '0') {
      win.localStorage?.removeItem(FIXTURE_STORAGE_KEY);

      return false;
    }

    return win.localStorage?.getItem(FIXTURE_STORAGE_KEY) === '1';
  } catch (e) {
    return false;
  }
}

export interface ReadOpts {
  /** Read the live cluster store even in fixture mode (list-page column, dashboard card). */
  live?: boolean;
}

function fixtureRead(store: any, opts: ReadOpts): boolean {
  return !opts.live && !!store.getters[`${ STORE }/isFixtureMode`];
}

/**
 * The shell resets the cluster store on a cluster or product switch without
 * telling this extension. A type counts as loaded only while `cluster/haveAll`
 * still holds; otherwise it is treated as loading (grey) until prefetch runs again.
 */
function stillLoaded(store: any, type: string): boolean {
  const fn = store.getters['cluster/haveAll'];

  return typeof fn === 'function' ? !!fn(type) : true;
}

export const CONTROLS_ID = `${ CONTROLS_CONFIGMAP.namespace }/${ CONTROLS_CONFIGMAP.name }`;

const parsed: { key: string; doc: ControlsDoc | null } = { key: '', doc: null };

/** Parse the ConfigMap once per uid and resourceVersion. */
export function controlsFromConfigMap(cm: KObj | undefined): ControlsDoc | null {
  if (!cm) {
    return null;
  }
  const key = `${ cm.metadata?.uid }:${ cm.metadata?.resourceVersion }`;

  if (parsed.key !== key) {
    parsed.key = key;
    parsed.doc = parseControls((cm as any).data?.[CONTROLS_CONFIGMAP.key]);
  }

  return parsed.doc;
}

export interface ControlsStatus {
  doc: ControlsDoc | null;
  state: ControlsState | undefined;
}

/**
 * The control map and how it loaded. Fixture mode (Ledger only) uses the
 * bundled sample; everything else reads the ConfigMap from the cluster store,
 * live, so an edit to the map shows without a reload.
 */
export function controlsFor(store: any, opts: ReadOpts = {}): ControlsStatus {
  if (fixtureRead(store, opts)) {
    return { doc: SAMPLE_CONTROLS, state: 'ready' };
  }
  const st: ControlsState | undefined = store.getters[`${ STORE }/controlsLoadState`];

  if (st !== 'ready') {
    return { doc: null, state: st };
  }
  const byId = store.getters['cluster/byId'];
  const cm = typeof byId === 'function' ? byId(TYPES.CONFIGMAP, CONTROLS_ID) : undefined;

  if (!cm) {
    return { doc: null, state: 'missing' };
  }
  const doc = controlsFromConfigMap(cm);

  return { doc, state: doc ? 'ready' : 'invalid' };
}

export function typeState(store: any, type: string, opts: ReadOpts = {}): TypeState | undefined {
  if (fixtureRead(store, opts)) {
    return 'ready';
  }
  const st: TypeState | undefined = store.getters[`${ STORE }/liveTypeStateFor`](type);

  return st === 'ready' && !stillLoaded(store, type) ? 'loading' : st;
}

/**
 * List of one type, or null when the type is missing or failed to load. An
 * empty array means the type loaded and has no objects, or is still loading.
 */
export function listFor(store: any, type: string, opts: ReadOpts = {}): KObj[] | null {
  if (fixtureRead(store, opts)) {
    return store.getters[`${ STORE }/fixtureList`](type);
  }
  const st = typeState(store, type, opts);

  if (st === 'missing' || st === 'error') {
    return null;
  }
  if (st !== 'ready') {
    return [];
  }

  return (store.getters['cluster/all'](type) || []) as KObj[];
}

/** Cheap change signature for one list: uid and resourceVersion of every object. */
export function signature(store: any, type: string, opts: ReadOpts = {}): string {
  const st = typeState(store, type, opts);
  const list = listFor(store, type, opts);

  if (st !== 'ready' || !list) {
    return `state:${ st }`;
  }

  return list.map((o) => `${ o.metadata?.uid || o.metadata?.name }:${ o.metadata?.resourceVersion || '' }`).join('|');
}

/**
 * Start feeding the session timeline from a component. Call it synchronously in
 * `mounted` (before any await), so Vue ties the watchers to the component and
 * stops them on unmount. A list that is not loaded yet is never observed, so a
 * reset cluster store cannot read as every object being removed.
 */
export function observeTypes(vm: any, types: string[], opts: ReadOpts = {}): void {
  const store = vm.$store;

  for (const type of types) {
    vm.$watch(
      () => signature(store, type, opts),
      () => {
        const fixture = fixtureRead(store, opts);
        const items = listFor(store, type, opts);

        if (typeState(store, type, opts) === 'ready' && items) {
          store.commit(`${ STORE }/observeTypeList`, {
            type, items, now: Date.now(), fixture
          });
        }
      },
      { immediate: true }
    );
  }
}
