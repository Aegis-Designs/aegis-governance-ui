/**
 * The sentence under each row and the short form of a gap (utils/sentence.ts).
 */
import { ResolvedRow } from '../utils/ledger';
import {
  failingClause, gapClause, GAP_MAX, rowFigure, rowSentence
} from '../utils/sentence';
import { ControlRow, Tone } from '../types';

function obj(name: string, tone: Tone, facts: any[] = [], kind = 'ClusterAdmissionPolicy') {
  return {
    ref: {
      type: 'x', kind, name, namespace: null, file: ''
    },
    chip: {
      tone, text: `${ tone } text`, facts
    },
  };
}

function row(tones: Tone[], extra: Partial<ControlRow> = {}, tone?: Tone): ResolvedRow {
  const order: Tone[] = ['none', 'error', 'warn', 'ok', 'info'];
  const worst = tone || order.find((t) => tones.includes(t)) || 'none';

  return {
    row: {
      id: 'C01', line: 1, risk: 'LLM01:2026 Prompt Injection', related: '', id2025: '', nist: '', noClusterControl: false, beat: '', evidence: '', gates: [], gap: '', files: [], objects: [], skipped: [], ...extra
    },
    objects: tones.map((t, i) => obj(`o${ i }`, t)),
    tone:    tones.length ? worst : 'none',
  };
}

describe('rowSentence', () => {
  it('Failing names the object and the condition that reads False', () => {
    const r = row(['ok', 'error']);

    r.objects[1] = obj('policy-guardrails', 'error', [{
      label: 'Accepted', value: 'false', tone: 'error'
    }], 'AgentgatewayPolicy');
    expect(rowSentence(r)).toBe('AgentgatewayPolicy policy-guardrails reports Accepted False.');
  });

  it('Failing falls back to the chip text when no fact is marked', () => {
    expect(failingClause(obj('scan', 'error', [], 'ClusterScan') as any)).toBe('ClusterScan scan reports error text.');
  });

  it('Settling, No data, Set in Git and In force each read as one plain sentence', () => {
    expect(rowSentence(row(['ok', 'warn', 'ok']))).toBe('1 of 3 objects still applying.');
    expect(rowSentence(row(['none', 'none', 'ok']))).toBe('2 of 3 objects could not be read.');
    expect(rowSentence(row([]))).toBe('No object here to read.');
    expect(rowSentence(row(['info']))).toBe('1 of 1 object set in Git, with no status to read.');
    expect(rowSentence(row(['ok', 'ok', 'ok', 'ok', 'info']))).toBe('4 of 5 objects in force. 1 set in Git.');
    expect(rowSentence(row(['ok', 'ok']))).toBe('2 of 2 objects in force.');
  });

  it('adds one open gap, cut to its first clause', () => {
    expect(rowSentence(row(['ok'], { gap: 'No output check for leaked keys; see EX-12 for why.' }))).toBe('1 of 1 object in force. One open gap: No output check for leaked keys.');
  });

  it('prefers the Remediation item over the gap text', () => {
    const r = row(['ok'], {
      gap:    'The gap.',
      remedy: {
        item: 'The item to fix', fix: 'pr', proof: [], doneWhen: '', escalation: null
      }
    });

    expect(rowSentence(r)).toContain('One open gap: The item to fix.');
  });

  it('a control with nothing in the cluster by nature says so', () => {
    expect(rowSentence(row([], { noClusterControl: true, gap: 'No banner yet.' }))).toBe('Nothing in the cluster can check this. One open gap: No banner yet.');
  });

  it('never writes an em dash, even when the gap text has one', () => {
    const r = row(['ok'], { gap: 'A gap \u2014 with a dash.' });

    expect(rowSentence(r)).toBe('1 of 1 object in force. One open gap: A gap.');
    [row(['warn']), row(['info']), row(['none']), r].forEach((x) => expect(rowSentence(x)).not.toContain('\u2014'));
  });
});

describe('gapClause', () => {
  it('cuts at the first sentence end, semicolon or bracket', () => {
    expect(gapClause('First part. Second part.')).toBe('First part');
    expect(gapClause('First part; second part')).toBe('First part');
    expect(gapClause('Process profile still in Monitor (EX-14)')).toBe('Process profile still in Monitor');
  });

  it('cuts a long clause on a word boundary, at most 90 characters plus the mark', () => {
    const long = 'Every model in the blueprint folder is named by digest and a validate step refuses a model named only by tag in any file';
    const cut = gapClause(long);

    expect(cut.endsWith('...')).toBe(true);
    const head = cut.slice(0, -3);

    expect(head.length).toBeLessThanOrEqual(GAP_MAX);
    expect(long.startsWith(head)).toBe(true);
    expect(long[head.length]).toBe(' ');
    // The sentence does not add a full stop after the three dots.
    expect(rowSentence(row(['ok'], { gap: long }))).toMatch(/[a-z]\.\.\.$/);
  });

  it('starts with a capital, as the matrix writes gaps in lower case', () => {
    expect(gapClause('no model card or UI banner in the repo yet')).toBe('No model card or UI banner in the repo yet');
  });

  it('keeps a short clause whole', () => {
    expect(gapClause('Short gap.')).toBe('Short gap');
    expect(gapClause('')).toBe('');
  });
});

describe('rowFigure', () => {
  it('counts in force, or set in Git for a row with nothing green', () => {
    expect(rowFigure(row(['ok', 'ok', 'ok', 'ok', 'warn'])).text).toBe('4 of 5 in force');
    expect(rowFigure(row(['info', 'info', 'info'])).text).toBe('3 of 3 set in Git');
    expect(rowFigure(row([])).m).toBe(0);
  });
});
