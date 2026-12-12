import {
  actions, aegisState, getters, mutations, MAX_EVENTS
} from '../store/aegis';
import { buildFixtures, FIXTURE_COMMIT } from '../utils/fixtures';
import { SAMPLE_CONTROLS, resolveAll } from '../utils/ledger';
import { TYPES } from '../types';

function ctx(state: any, rootGetters: any = {}, dispatch: any = jest.fn()) {
  return {
    state,
    rootGetters,
    dispatch,
    commit: (name: string, payload?: any) => (mutations as any)[name](state, payload),
  };
}

describe('prefetch', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/');
    window.localStorage.clear();
  });

  it('marks a type with no schema missing, warns once, and never lists it', async() => {
    const state = aegisState();
    const dispatch = jest.fn();
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const c = ctx(state, { 'cluster/schemaFor': () => null }, dispatch);

    await actions.prefetch(c, { types: [TYPES.AGPOL] });
    state.typeState = {};
    await actions.prefetch(c, { types: [TYPES.AGPOL] });

    expect(state.typeState[TYPES.AGPOL]).toBe('missing');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('lists a known type through cluster/findAll (Steve, default watch)', async() => {
    const state = aegisState();
    const dispatch = jest.fn().mockResolvedValue([]);

    await actions.prefetch(ctx(state, { 'cluster/schemaFor': () => ({ id: TYPES.CAP }) }, dispatch), { types: [TYPES.CAP] });

    expect(dispatch).toHaveBeenCalledWith('cluster/findAll', { type: TYPES.CAP }, { root: true });
    expect(state.typeState[TYPES.CAP]).toBe('ready');
  });

  it('marks a failed list as error (grey)', async() => {
    const state = aegisState();

    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    await actions.prefetch(ctx(state, { 'cluster/schemaFor': () => ({}) }, jest.fn().mockRejectedValue(new Error('403'))), { types: [TYPES.CAP] });

    expect(state.typeState[TYPES.CAP]).toBe('error');
  });

  it('switches to fixtures with ?aegis-fixtures=1 and reads nothing from the cluster', async() => {
    window.history.replaceState({}, '', '/?aegis-fixtures=1');
    const state = aegisState();
    const dispatch = jest.fn();

    await actions.prefetch(ctx(state, { 'cluster/schemaFor': () => ({}) }, dispatch), { types: [TYPES.CAP], allowFixtureSwitch: true });

    expect(state.fixtureMode).toBe(true);
    expect(dispatch).not.toHaveBeenCalled();
    expect(getters.typeStateFor(state)(TYPES.CAP)).toBe('ready');
  });
});

describe('fixture switch is the Ledger\'s alone', () => {
  it('the column and the card cannot switch fixture mode on, and read live in it', async() => {
    window.history.replaceState({}, '', '/?aegis-fixtures=1');
    const state = aegisState();
    const dispatch = jest.fn().mockResolvedValue([]);

    await actions.prefetch(ctx(state, { 'cluster/schemaFor': () => ({}) }, dispatch), { types: [TYPES.CAP], live: true });
    expect(state.fixtureMode).toBe(false);
    expect(dispatch).toHaveBeenCalledWith('cluster/findAll', { type: TYPES.CAP }, { root: true });
    window.history.replaceState({}, '', '/');
    window.localStorage.clear();
  });
});

describe('timeline mutations', () => {
  it('caps the timeline', () => {
    const state = aegisState();
    const obj = (spec: any, g: number) => ({
      metadata: {
        name: 'p', uid: 'u', generation: g
      },
      spec
    });

    mutations.observeTypeList(state, {
      type: TYPES.CAP, items: [obj(0, 1)], now: 1
    });
    for (let i = 1; i <= MAX_EVENTS + 20; i++) {
      mutations.observeTypeList(state, {
        type: TYPES.CAP, items: [obj(i, i + 1)], now: i
      });
    }
    expect(state.live.events).toHaveLength(MAX_EVENTS);
    expect(state.live.startedAt).toBe(1);
  });
});

describe('fixtures', () => {
  const fx = buildFixtures();
  const list = (t: string) => fx[t] || [];

  it('use only fake commits and fake uids', () => {
    const text = JSON.stringify(fx);

    expect(text).toContain(FIXTURE_COMMIT);
    const uids = Object.values(fx).flat().map((o) => o.metadata.uid);

    expect(uids.every((u) => u?.startsWith('fixture-'))).toBe(true);
  });

  it('render all 16 rows with every tone the legend names, grey included', () => {
    const rows = resolveAll(SAMPLE_CONTROLS, list, () => 'ready');
    const tones = new Set(rows.map((r) => r.tone));

    expect(rows).toHaveLength(16);
    expect(tones).toEqual(new Set(['ok', 'info', 'warn', 'none']));
    // C07 has no cluster control and must be grey, not green
    expect(rows.find((r) => r.row.id === 'C07')?.tone).toBe('none');
  });

  it('simulate edit and revert gives EDITED then RESTORED', () => {
    jest.useFakeTimers();
    const state = aegisState();
    const c = ctx(state);

    mutations.setFixtureMode(state, true);
    const observe = (now: number) => mutations.observeTypeList(state, {
      type: TYPES.AGPOL, items: state.fixtures[TYPES.AGPOL], now, fixture: true
    });

    observe(1);
    actions.simulateEditAndRevert(c, { revertAfterMs: 6000 });
    observe(2);
    jest.advanceTimersByTime(6000);
    observe(3);

    expect(state.fx.events.map((e) => [e.kind, e.name])).toEqual([['edited', 'sample-guardrails'], ['restored', 'sample-guardrails']]);
    jest.useRealTimers();
  });

  it('simulate does nothing outside fixture mode', () => {
    const state = aegisState();

    actions.simulateEditAndRevert(ctx(state));
    expect(state.live.events).toEqual([]);
  });
});

describe('change map (0.4.0)', () => {
  const ctxF = (state: any, dispatch: any) => ({
    state, rootGetters: { 'cluster/byId': () => undefined }, dispatch, commit: (name: string, payload?: any) => (mutations as any)[name](state, payload),
  });

  it('reads the change map by id, one cluster/find, and marks it ready', async() => {
    const state = aegisState();
    const dispatch = jest.fn().mockResolvedValue({});

    await actions.loadFactory(ctxF(state, dispatch));
    expect(dispatch).toHaveBeenCalledWith('cluster/find', { type: TYPES.CONFIGMAP, id: 'cattle-ui-plugin-system/aegis-factory-changes' }, { root: true });
    expect(state.factoryState).toBe('ready');
  });

  it('a 404 is missing, anything else is error, and either warns once', async() => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const state = aegisState();

    await actions.loadFactory(ctxF(state, jest.fn().mockRejectedValue({ status: 404 })));
    expect(state.factoryState).toBe('missing');
    await actions.loadFactory(ctxF(state, jest.fn().mockRejectedValue({ status: 403 })));
    expect(state.factoryState).toBe('error');
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('a cluster switch forgets it', () => {
    const state = aegisState();

    mutations.bindCluster(state, 'local');
    state.factoryState = 'ready';
    mutations.bindCluster(state, 'c-m-abc123');
    expect(state.factoryState).toBeUndefined();
  });
});
