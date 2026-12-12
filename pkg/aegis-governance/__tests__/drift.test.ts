import { emptyDrift, isEdited, observeList } from '../utils/drift';
import { fnv1a, specHash, stableStringify } from '../utils/hash';
import { KObj, TYPES } from '../types';

const T = TYPES.AGPOL;

function pol(spec: any, generation: number, rv = generation): KObj {
  return {
    metadata: {
      name: 'sample-guardrails', namespace: 'agentgateway-system', uid: 'uid-1', generation, resourceVersion: String(rv)
    },
    spec,
  };
}

describe('spec hash', () => {
  it('ignores key order, keeps array order', () => {
    expect(stableStringify({ b: 1, a: { d: 2, c: 3 } })).toBe(stableStringify({ a: { c: 3, d: 2 }, b: 1 }));
    expect(specHash([1, 2])).not.toBe(specHash([2, 1]));
  });

  it('treats undefined keys as absent', () => {
    expect(specHash({ a: 1, b: undefined })).toBe(specHash({ a: 1 }));
  });

  it('is a fixed 8 hex FNV-1a', () => {
    expect(fnv1a('')).toBe('811c9dc5');
    expect(specHash({ x: 1 })).toMatch(/^[0-9a-f]{8}$/);
  });
});

describe('session timeline', () => {
  const load = { action: 'Reject' };
  const edit = { action: 'Audit' };

  it('records nothing on the first list (that is the load copy)', () => {
    const s = emptyDrift();

    expect(observeList(s, T, [pol(load, 4)], 1)).toEqual([]);
    expect(Object.keys(s.tracks)).toHaveLength(1);
  });

  it('marks EDITED when the spec hash changes, RESTORED when it matches the load copy again', () => {
    const s = emptyDrift();

    observeList(s, T, [pol(load, 4)], 1);
    const e1 = observeList(s, T, [pol(edit, 5)], 2);

    expect(e1).toHaveLength(1);
    expect(e1[0]).toMatchObject({
      kind: 'edited', fromGen: 4, toGen: 5, name: 'sample-guardrails', at: 2
    });
    expect(isEdited(s, T, pol(edit, 5))).toBe(true);

    const e2 = observeList(s, T, [pol(load, 6)], 8);

    expect(e2[0]).toMatchObject({
      kind: 'restored', fromGen: 5, toGen: 6
    });
    expect(e2[0].race).toBeUndefined();
    expect(isEdited(s, T, pol(load, 6))).toBe(false);
  });

  it('does not rely on generation coming back (it only goes up)', () => {
    const s = emptyDrift();

    observeList(s, T, [pol(load, 4)], 1);
    observeList(s, T, [pol(edit, 5)], 2);
    const e = observeList(s, T, [pol(load, 6)], 3);

    expect(e.map((x) => x.kind)).toEqual(['restored']);
  });

  it('a second edit before the revert reads "changed again"', () => {
    const s = emptyDrift();

    observeList(s, T, [pol(load, 4)], 1);
    observeList(s, T, [pol(edit, 5)], 2);
    const e = observeList(s, T, [pol({ action: 'Mask' }, 6)], 3);

    expect(e[0].kind).toBe('edited');
    expect(e[0].detail).toBe('spec changed again');
  });

  it('race: the edit and the revert both landed between two watch events', () => {
    const s = emptyDrift();

    observeList(s, T, [pol(load, 4)], 1);
    const e = observeList(s, T, [pol(load, 6)], 2);

    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({
      kind: 'restored', race: true, fromGen: 4, toGen: 6
    });
  });

  it('a status-only update (same spec, same generation) records nothing', () => {
    const s = emptyDrift();

    observeList(s, T, [pol(load, 4, 10)], 1);
    expect(observeList(s, T, [pol(load, 4, 11)], 2)).toEqual([]);
  });

  it('reports objects that appear or go after the load', () => {
    const s = emptyDrift();

    observeList(s, T, [pol(load, 4)], 1);
    const other: KObj = {
      metadata: {
        name: 'new', uid: 'uid-2', generation: 1
      },
      spec: {}
    };
    const added = observeList(s, T, [pol(load, 4), other], 2);

    expect(added.map((e) => [e.kind, e.name])).toEqual([['added', 'new']]);
    const removed = observeList(s, T, [other], 3);

    expect(removed.map((e) => [e.kind, e.name])).toEqual([['removed', 'sample-guardrails']]);
  });

  it('tracks GitRepo commit moves', () => {
    const s = emptyDrift();
    const repo = (commit: string): KObj => ({
      metadata: {
        name: 'platform', uid: 'g', generation: 1
      },
      spec:   {},
      status: { commit }
    });

    observeList(s, TYPES.GIT_REPO, [repo('a'.repeat(40))], 1);
    const e = observeList(s, TYPES.GIT_REPO, [repo('b'.repeat(40))], 2);

    expect(e[0]).toMatchObject({ kind: 'commit', detail: 'synced commit moved from aaaaaaa to bbbbbbb' });
  });

  it('shows Fleet modifiedStatus when it appears and clears', () => {
    const s = emptyDrift();
    const bd = (modifiedStatus?: any[]): KObj => ({
      metadata: {
        name: 'policies-gateway', uid: 'bd', generation: 1
      },
      spec:   {},
      status: { modifiedStatus }
    });

    observeList(s, TYPES.BUNDLE_DEPLOY, [bd()], 1);
    const on = observeList(s, TYPES.BUNDLE_DEPLOY, [bd([{
      kind: 'AgentgatewayPolicy', name: 'sample-guardrails', patch: '{}'
    }])], 2);

    expect(on[0]).toMatchObject({ kind: 'modified', detail: 'Fleet records 1 modified resource' });
    const off = observeList(s, TYPES.BUNDLE_DEPLOY, [bd([])], 3);

    expect(off[0].detail).toBe('Fleet no longer records a modified resource');
  });

  it('gives every event a rising sequence number', () => {
    const s = emptyDrift();

    observeList(s, T, [pol(load, 4)], 1);
    const a = observeList(s, T, [pol(edit, 5)], 2);
    const b = observeList(s, T, [pol(load, 6)], 3);

    expect(b[0].seq).toBeGreaterThan(a[0].seq);
  });
});
