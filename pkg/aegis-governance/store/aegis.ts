/**
 * The `aegis` store. It holds no Kubernetes objects of its own (the shell's
 * cluster store does that); it holds what this extension adds: how each type
 * loaded, the spec-hash tracks, the session timeline, and the fixture set.
 *
 * Live and fixture data never mix. Live drift and events are kept apart from
 * fixture drift and events, the list-page column and the dashboard card always
 * read live, and only the Ledger page can switch fixture mode on.
 *
 * The shell resets the cluster store when the cluster or the product's store
 * changes, but it does not reset this module. So the module records the
 * cluster id it loaded for, resets itself when that changes, and treats a
 * "ready" type as stale whenever `cluster/haveAll` no longer holds.
 *
 * Getter, mutation and action names avoid the core store's (all, byId, load,
 * reset, request, generation and so on), because addDashboardStore merges this
 * module into a core store module.
 */
import {
  ControlsState, KObj, STORE, TimelineEvent, TypeState, TYPES
} from '../types';
import { DriftState, emptyDrift, observeList } from '../utils/drift';
import { buildFixtures, editedGuardrails, SAMPLE_GUARDRAILS } from '../utils/fixtures';
import { controlsFromConfigMap, CONTROLS_ID, fixtureModeRequested } from '../utils/source';
import { typesIn } from '../utils/ledger';

export const MAX_EVENTS = 200;
export const REVERT_AFTER_MS = 6000;

export interface Session {
  drift: DriftState;
  events: TimelineEvent[];
  startedAt: number | null;
}

export interface AegisState {
  clusterId: string | null;
  typeState: Record<string, TypeState>;
  controlsState?: ControlsState;
  live: Session;
  fx: Session;
  fixtureMode: boolean;
  fixtures: Record<string, KObj[]>;
  /** Pristine copy of the sample guardrails policy while a simulated edit is pending. */
  simulating: KObj | null;
  warned: Record<string, boolean>;
}

function emptySession(): Session {
  return {
    drift: emptyDrift(), events: [], startedAt: null
  };
}

export function aegisState(): AegisState {
  return {
    clusterId:   null,
    typeState:   {},
    live:        emptySession(),
    fx:          emptySession(),
    fixtureMode: false,
    fixtures:    {},
    simulating:  null,
    warned:      {},
  };
}

function session(state: AegisState): Session {
  return state.fixtureMode ? state.fx : state.live;
}

export const getters = {
  /** Type state for the Ledger: everything reads "ready" in fixture mode. */
  typeStateFor:      (state: AegisState) => (type: string): TypeState | undefined => (state.fixtureMode ? 'ready' : state.typeState[type]),
  /** Type state of the live cluster store, whatever the mode. */
  liveTypeStateFor:  (state: AegisState) => (type: string): TypeState | undefined => state.typeState[type],
  controlsLoadState: (state: AegisState) => state.controlsState,
  isFixtureMode:     (state: AegisState) => state.fixtureMode,
  isSimulating:      (state: AegisState) => !!state.simulating,
  fixtureList:       (state: AegisState) => (type: string): KObj[] => state.fixtures[type] || [],
  timeline:          (state: AegisState) => session(state).events,
  watchedCount:      (state: AegisState) => Object.keys(session(state).drift.tracks).length,
  startedAt:         (state: AegisState) => session(state).startedAt,
  /** Live drift, for the list-page column. */
  driftState:        (state: AegisState) => state.live.drift,
};

export const mutations = {
  /** Forget everything tied to a cluster when the cluster changes. */
  bindCluster(state: AegisState, clusterId: string | null) {
    if (state.clusterId !== clusterId) {
      state.clusterId = clusterId;
      state.typeState = {};
      state.controlsState = undefined;
      state.live = emptySession();
    }
  },

  resetAegis(state: AegisState) {
    Object.assign(state, aegisState());
  },

  setTypeState(state: AegisState, { type, value }: { type: string; value: TypeState }) {
    state.typeState = { ...state.typeState, [type]: value };
  },

  setControlsState(state: AegisState, value: ControlsState) {
    state.controlsState = value;
  },

  noteWarned(state: AegisState, type: string) {
    state.warned = { ...state.warned, [type]: true };
  },

  observeTypeList(state: AegisState, {
    type, items, now, fixture = false
  }: { type: string; items: KObj[]; now: number; fixture?: boolean }) {
    const s = fixture ? state.fx : state.live;

    if (s.startedAt === null) {
      s.startedAt = now;
    }
    const fresh = observeList(s.drift, type, items, now);

    if (fresh.length) {
      s.events = [...s.events, ...fresh].slice(-MAX_EVENTS);
    }
  },

  clearTimeline(state: AegisState) {
    session(state).events = [];
  },

  setFixtureMode(state: AegisState, on: boolean) {
    state.fixtureMode = on;
    state.fixtures = on ? buildFixtures() : {};
    state.fx = emptySession();
    state.simulating = null;
  },

  setSimulating(state: AegisState, obj: KObj | null) {
    state.simulating = obj;
  },

  replaceFixture(state: AegisState, { type, obj }: { type: string; obj: KObj }) {
    const list = state.fixtures[type] || [];

    state.fixtures = {
      ...state.fixtures,
      [type]: list.map((o) => (o.metadata.uid === obj.metadata.uid ? obj : o)),
    };
  },
};

function haveAll(rootGetters: any, type: string): boolean {
  const fn = rootGetters?.['cluster/haveAll'];

  return typeof fn === 'function' ? !!fn(type) : true;
}

export const actions = {
  /**
   * Load each type through the cluster store, which opens the watch. A type the
   * cluster has no schema for is marked missing (grey) with one console warning.
   *
   * `live: true` loads live data even in fixture mode (the column and the card).
   * `allowFixtureSwitch: true` lets the URL or localStorage switch fixture mode
   * on or off; only the Ledger passes it.
   */
  async prefetch({
    state, commit, rootGetters, dispatch
  }: any, {
    types, live = false, allowFixtureSwitch = false, controls = false
  }: { types: string[]; live?: boolean; allowFixtureSwitch?: boolean; controls?: boolean }) {
    if (allowFixtureSwitch) {
      const want = fixtureModeRequested();

      if (want !== state.fixtureMode) {
        commit('setFixtureMode', want);
      }
    }
    if (state.fixtureMode && !live) {
      return;
    }
    commit('bindCluster', rootGetters?.clusterId ?? null);

    // The control map first: the types it names are listed with the rest.
    if (controls) {
      await dispatch('loadControls');
      const doc = controlsFromConfigMap(rootGetters['cluster/byId']?.(TYPES.CONFIGMAP, CONTROLS_ID));

      if (doc) {
        types = [...new Set([...types, ...typesIn(doc)])];
      }
    }

    await Promise.all(types.map(async(type: string) => {
      const current = state.typeState[type];

      if (current === 'loading' || (current === 'ready' && haveAll(rootGetters, type))) {
        return;
      }
      let schema;

      try {
        schema = rootGetters['cluster/schemaFor'](type, false, false);
      } catch (e) {
        schema = null;
      }
      if (!schema) {
        commit('setTypeState', { type, value: 'missing' });
        if (!state.warned[type]) {
          commit('noteWarned', type);
          console.warn(`[aegis-governance] no schema for ${ type } in this cluster; its chips stay grey`); // eslint-disable-line no-console
        }

        return;
      }
      commit('setTypeState', { type, value: 'loading' });
      try {
        await dispatch('cluster/findAll', { type }, { root: true });
        commit('setTypeState', { type, value: 'ready' });
      } catch (e) {
        commit('setTypeState', { type, value: 'error' });
        console.warn(`[aegis-governance] could not list ${ type }; its chips stay grey`, e); // eslint-disable-line no-console
      }
    }));
  },

  /**
   * Read the control map ConfigMap through Steve (cluster/find opens a watch on
   * it). A 404 is "missing"; any other failure, RBAC included, is "error".
   */
  async loadControls({
    state, commit, rootGetters, dispatch
  }: any) {
    const byId = rootGetters['cluster/byId'];
    const have = typeof byId === 'function' && byId(TYPES.CONFIGMAP, CONTROLS_ID);

    if (state.controlsState === 'loading' || (state.controlsState === 'ready' && have)) {
      return;
    }
    commit('setControlsState', 'loading');
    try {
      await dispatch('cluster/find', { type: TYPES.CONFIGMAP, id: CONTROLS_ID }, { root: true });
      commit('setControlsState', 'ready');
    } catch (e: any) {
      const code = e?.status ?? e?._status ?? e?.code;

      commit('setControlsState', code === 404 || code === 'NotFound' ? 'missing' : 'error');
      if (!state.warned.controls) {
        commit('noteWarned', 'controls');
        console.warn(`[aegis-governance] control map ConfigMap ${ CONTROLS_ID } not readable; the Ledger stays empty`, e); // eslint-disable-line no-console
      }
    }
  },

  /** Called by the shell on logout (Plugin.onLogOut dispatches `<store>/onLogout`). */
  onLogout({ commit }: any) {
    commit('resetAegis');
  },

  setFixtures({ commit }: any, on: boolean) {
    commit('setFixtureMode', on);
  },

  /**
   * Fixture mode only: edit the sample guardrails policy, then restore it the way Fleet's
   * correctDrift would. A second call while a revert is pending does nothing.
   */
  simulateEditAndRevert({ state, commit }: any, { revertAfterMs = REVERT_AFTER_MS }: { revertAfterMs?: number } = {}) {
    if (!state.fixtureMode || state.simulating) {
      return;
    }
    const list: KObj[] = state.fixtures[TYPES.AGPOL] || [];
    const original = list.find((o) => o.metadata.name === SAMPLE_GUARDRAILS);

    if (!original) {
      return;
    }
    const pristine: KObj = JSON.parse(JSON.stringify(original));
    const edited = editedGuardrails(original);

    commit('setSimulating', pristine);
    commit('replaceFixture', { type: TYPES.AGPOL, obj: edited });
    setTimeout(() => {
      if (!state.fixtureMode || !state.simulating) {
        return;
      }
      const restored: KObj = JSON.parse(JSON.stringify(state.simulating));

      restored.metadata.generation = (edited.metadata.generation || 1) + 1;
      restored.metadata.resourceVersion = String(Number(edited.metadata.resourceVersion || 0) + 1);
      commit('replaceFixture', { type: TYPES.AGPOL, obj: restored });
      commit('setSimulating', null);
    }, revertAfterMs);
  },
};

export const aegisStore = {
  specifics: {
    state: aegisState, getters, mutations, actions
  },
  config: { namespace: STORE },
};
