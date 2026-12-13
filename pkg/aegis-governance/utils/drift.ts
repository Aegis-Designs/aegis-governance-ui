/**
 * Session timeline: spec-hash drift detection in the browser. Pure: the store
 * calls `observeList` with each fresh list of one type and appends the events.
 *
 * Why a hash and not metadata.generation: generation only goes up, so "the
 * generation came back" never happens. The first time an object is seen its spec
 * hash becomes the load copy. A watch event that changes the hash is EDITED; one
 * that brings it back to the load copy is RESTORED. If Fleet's revert lands before
 * the browser sees the edit, the hash looks unchanged but generation has moved;
 * that is reported as a RESTORED with `race: true`.
 */
import { KObj, TimelineEvent, TimelineKind, TYPES } from '../types';
import { specHash } from './hash';
import { COPY } from './copy';

export interface Track {
  uid: string;
  type: string;
  name: string;
  namespace?: string;
  loadHash: string;
  loadGen?: number;
  lastHash: string;
  lastGen?: number;
  /** GitRepo only: last synced commit seen. */
  lastCommit?: string;
  /** BundleDeployment only: count of modifiedStatus entries last seen. */
  lastModified?: number;
}

export interface DriftState {
  tracks: Record<string, Track>;
  /** Types that have had their first list observed (that list is the load copy). */
  loaded: Record<string, boolean>;
  seq: number;
}

export function emptyDrift(): DriftState {
  return {
    tracks: {}, loaded: {}, seq: 0
  };
}

function keyOf(type: string, obj: KObj): string {
  return obj.metadata?.uid || `${ type }/${ obj.metadata?.namespace || '' }/${ obj.metadata?.name }`;
}

type NewEvent = Omit<TimelineEvent, 'seq' | 'at'>;

function event(kind: TimelineKind, t: Track, detail: string, extra: Partial<NewEvent> = {}): NewEvent {
  return {
    kind, type: t.type, name: t.name, namespace: t.namespace, detail, ...extra
  };
}

const FLEET_OWNED = new Set<string>([TYPES.GIT_REPO, TYPES.BUNDLE_DEPLOY]);

function shaShort(sha?: string): string {
  return sha ? sha.slice(0, 7) : 'none';
}

/** Compare one object with its track. Returns the events and mutates the track. */
export function observeOne(t: Track, obj: KObj): NewEvent[] {
  const out: NewEvent[] = [];
  const h = specHash(obj.spec);
  const g = obj.metadata?.generation;
  const gens = { fromGen: t.lastGen, toGen: g };

  // Fleet rewrites GitRepo and BundleDeployment specs on every normal sync, so
  // those are never spec-hashed; they report commit moves and modifiedStatus only.
  if (!FLEET_OWNED.has(t.type)) {
    if (h !== t.lastHash) {
      if (h === t.loadHash) {
        out.push(event('restored', t, COPY.strip.specLoad, gens));
      } else {
        out.push(event('edited', t, t.lastHash === t.loadHash ? COPY.strip.specDiffers : COPY.strip.specAgain, gens));
      }
    } else if (g !== undefined && t.lastGen !== undefined && g > t.lastGen) {
      // Same hash as last time, but generation moved: two changes landed between watch events.
      if (h === t.loadHash) {
        out.push(event('restored', t, COPY.strip.race, { ...gens, race: true }));
      } else {
        out.push(event('edited', t, COPY.strip.raceEdited, { ...gens, race: true }));
      }
    }
  }
  t.lastHash = h;
  t.lastGen = g;

  if (t.type === TYPES.GIT_REPO) {
    const commit: string | undefined = obj.status?.commit;

    if (commit && t.lastCommit && commit !== t.lastCommit) {
      out.push(event('commit', t, COPY.strip.commitMoved(shaShort(t.lastCommit), shaShort(commit)), { commit: shaShort(commit) }));
    }
    if (commit) {
      t.lastCommit = commit;
    }
  }

  if (t.type === TYPES.BUNDLE_DEPLOY) {
    const n = (obj.status?.modifiedStatus || []).length;

    if (t.lastModified !== undefined && n !== t.lastModified) {
      out.push(event('modified', t, n ? COPY.strip.modifiedOn(n) : COPY.strip.modifiedOff));
    }
    t.lastModified = n;
  }

  return out;
}

function newTrack(type: string, key: string, obj: KObj): Track {
  const h = specHash(obj.spec);

  return {
    uid:          key,
    type,
    name:         obj.metadata?.name,
    namespace:    obj.metadata?.namespace,
    loadHash:     h,
    loadGen:      obj.metadata?.generation,
    lastHash:     h,
    lastGen:      obj.metadata?.generation,
    lastCommit:   type === TYPES.GIT_REPO ? obj.status?.commit : undefined,
    lastModified: type === TYPES.BUNDLE_DEPLOY ? (obj.status?.modifiedStatus || []).length : undefined,
  };
}

/**
 * Observe a full list of one type. The first call for a type only records load
 * copies. Later calls report changes, objects that appear, and objects that go.
 */
export function observeList(state: DriftState, type: string, items: KObj[], now: number): TimelineEvent[] {
  const first = !state.loaded[type];
  const seenKeys = new Set<string>();
  const out: TimelineEvent[] = [];
  const push = (e: NewEvent) => out.push({
    ...e, seq: ++state.seq, at: now
  });

  for (const obj of items || []) {
    if (!obj?.metadata?.name) {
      continue;
    }
    const key = keyOf(type, obj);

    seenKeys.add(key);
    const t = state.tracks[key];

    if (!t) {
      state.tracks[key] = newTrack(type, key, obj);
      if (!first) {
        push(event('added', state.tracks[key], COPY.strip.appeared, { toGen: obj.metadata.generation }));
      }
      continue;
    }
    observeOne(t, obj).forEach(push);
  }

  if (!first) {
    for (const [key, t] of Object.entries(state.tracks)) {
      if (t.type === type && !seenKeys.has(key)) {
        push(event('removed', t, COPY.strip.vanished));
        delete state.tracks[key];
      }
    }
  }
  state.loaded[type] = true;

  return out;
}

/** Track for an object, if seen this session. */
export function trackFor(state: DriftState, type: string, obj: KObj): Track | undefined {
  return state.tracks[keyOf(type, obj)];
}

/** Has this object's spec moved away from its load copy right now? */
export function isEdited(state: DriftState, type: string, obj: KObj): boolean {
  const t = trackFor(state, type, obj);

  return !!t && t.lastHash !== t.loadHash;
}
