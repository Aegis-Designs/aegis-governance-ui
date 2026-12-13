/**
 * Status words, groups, triage order and the most pressing line (utils/rank.ts).
 */
import { ResolvedRow } from '../utils/ledger';
import {
  groupCounts, groupOf, groupRows, mostPressing, needsTriage, openGap, rowStatus, sortForTriage
} from '../utils/rank';
import { ControlRow, Tone } from '../types';

function row(id: string, tone: Tone, extra: Partial<ControlRow> = {}): ResolvedRow {
  return {
    row: {
      id, line: 1, risk: `${ id } risk`, related: '', id2025: 'n/a', nist: '', noClusterControl: false, beat: '', evidence: '', gates: [], gap: '', files: [], objects: [], skipped: [], ...extra
    },
    objects: [{
      ref: {
        type: 'x', kind: 'X', name: id.toLowerCase(), namespace: null, file: ''
      },
      chip: {
        tone, text: tone, facts: []
      }
    }],
    tone,
  };
}

const gap = { gap: 'Something is missing.' };
const triage = {
  remedy: {
    item: 'Promote the profile to Protect in NeuVector.', fix: 'escalate' as const, proof: [], doneWhen: '', escalation: 'neuvector-protect' as const
  }
};

describe('rowStatus and groups', () => {
  it('maps each tone to one of five status words', () => {
    expect(['error', 'warn', 'none', 'ok', 'info'].map((t) => rowStatus(row('C01', t as Tone)))).toEqual(['failing', 'settling', 'nodata', 'inforce', 'set']);
  });

  it('a control with no cluster control by nature is Set in Git, never No data', () => {
    expect(rowStatus(row('C07', 'none', { noClusterControl: true }))).toBe('set');
  });

  it('an open gap is a group, not a status, and only when nothing is worse', () => {
    expect(openGap(row('C01', 'ok', gap))).toBe(true);
    expect(rowStatus(row('C01', 'ok', gap))).toBe('inforce');
    expect(groupOf(row('C01', 'ok', gap))).toBe('gap');
    expect(groupOf(row('C01', 'info', gap))).toBe('gap');
    expect(groupOf(row('C01', 'error', gap))).toBe('failing');
    expect(groupOf(row('C01', 'warn', gap))).toBe('settling');
    expect(groupOf(row('C01', 'none', gap))).toBe('nodata');
    expect(openGap(row('C01', 'ok'))).toBe(false);
  });

  it('a remedy entry alone opens a gap, and an escalation reads Needs triage', () => {
    expect(openGap(row('C10', 'ok', triage))).toBe(true);
    expect(needsTriage(row('C10', 'ok', triage))).toBe(true);
    expect(needsTriage(row('C04', 'ok', gap))).toBe(false);
  });

  it('counts each group and hides empty ones', () => {
    const rows = [row('C01', 'ok'), row('C02', 'ok', gap), row('C03', 'info')];

    expect(groupCounts(rows)).toMatchObject({
      failing: 0, gap: 1, inforce: 1, set: 1
    });
    expect(groupRows(rows).map((g) => g.key)).toEqual(['gap', 'inforce', 'set']);
  });
});

describe('triage order', () => {
  it('sorts Failing, Settling, No data, open gaps (Needs triage first), In force, Set in Git', () => {
    const rows = [
      row('C01', 'info'), row('C02', 'ok'), row('C03', 'ok', gap), row('C04', 'none'),
      row('C05', 'warn'), row('C06', 'error'), row('C07', 'ok', triage),
    ];

    expect(sortForTriage(rows).map((r) => r.row.id)).toEqual(['C06', 'C05', 'C04', 'C07', 'C03', 'C02', 'C01']);
  });

  it('is stable: ties keep the map\'s order', () => {
    const rows = ['C09', 'C02', 'C11', 'C01'].map((id) => row(id, 'ok'));

    expect(sortForTriage(rows).map((r) => r.row.id)).toEqual(['C09', 'C02', 'C11', 'C01']);
  });
});

describe('mostPressing', () => {
  it('names the worst row', () => {
    const p = mostPressing([row('C01', 'ok'), row('C02', 'warn'), row('C03', 'error')]);

    expect(p.kind).toBe('failing');
    expect((p as any).row.row.id).toBe('C03');
  });

  it('puts Needs triage first among open gaps', () => {
    const p = mostPressing([row('C01', 'ok', gap), row('C02', 'ok', triage)]);

    expect(p.kind).toBe('gap');
    expect((p as any).row.row.id).toBe('C02');
  });

  it('says nothing needs you when every row is in force or set in Git', () => {
    expect(mostPressing([row('C01', 'ok'), row('C02', 'info')])).toEqual({
      kind: 'clear', good: 2, total: 2
    });
    expect(mostPressing([])).toEqual({
      kind: 'clear', good: 0, total: 0
    });
  });
});
