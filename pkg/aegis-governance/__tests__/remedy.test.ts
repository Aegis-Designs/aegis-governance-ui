/**
 * Level 1 remediation (0.3.0): the brief builder, the escalation guard and the
 * text each button copies. Nothing here may write to the cluster or the repo.
 */
import {
  buildBrief, triageNote, claudePrompt, fixKind, gateCommands, guard, hasFix, lizContext, lizQuestion
} from '../utils/remedy';
import { SAMPLE_CONTROLS } from '../utils/ledger';
import { ControlRow } from '../types';

const sample = (id: string) => SAMPLE_CONTROLS.rows.find((r) => r.id === id)!;

function row(over: Partial<ControlRow> = {}): ControlRow {
  return {
    id:               'C99',
    line:             1,
    risk:             'LLM04:2026 Supply Chain',
    related:          '',
    id2025:           'LLM03:2025',
    nist:             '',
    noClusterControl: false,
    beat:             '3',
    evidence:         '',
    gates:            ['G-ONE', 'G-TWO'],
    gap:              'no image build-and-sign workflow yet',
    files:            [
      {
        token: 'a', path: 'policies/a.yaml', kind: 'file', resolved: true
      },
      {
        token: 'b', path: 'policies/missing.yaml', kind: 'file', resolved: false
      },
    ],
    objects:  [],
    skipped:  [],
    gateInfo: {
      'G-ONE': {
        title: 'One', command: 'kubectl get one', passWhen: 'one is there'
      },
      'G-TWO': {
        title: 'Two', command: 'kubectl get two | grep x', passWhen: 'two is there'
      },
    },
    ...over,
  };
}

const doc = {
  source: {
    repo: 'Aegis-Designs/r620-suse-ai-lab', path: 'docs/control-matrix.md', commit: 'a'.repeat(40), committedAt: ''
  }
};

describe('which rows get a Fix this button', () => {
  it('a row with a gap or a Remediation entry, and no other', () => {
    expect(hasFix(row())).toBe(true);
    expect(hasFix(row({ gap: '' }))).toBe(false);
    expect(hasFix(row({
      gap:    '',
      remedy: {
        item: 'x', fix: 'pr', proof: [], doneWhen: '', escalation: null
      }
    }))).toBe(true);
    expect(fixKind(row({ gap: '   ' }))).toBeNull();
  });

  it('the sample map has a PR row, a checklist row and a Needs triage row', () => {
    expect(fixKind(sample('C04'))).toBe('pr');
    expect(fixKind(sample('C14'))).toBe('checklist');
    expect(fixKind(sample('C10'))).toBe('escalate');
    expect(fixKind(sample('C01'))).toBeNull();
  });
});

describe('escalation guard', () => {
  it('takes the item the Remediation table names', () => {
    const g = guard(row({
      remedy: {
        item: '', fix: 'escalate', proof: [], doneWhen: '', escalation: 'psa'
      }
    }));

    expect(g).toEqual({ needsTriage: true, reasons: [{ key: 'psa', detected: false }] });
  });

  it.each([
    ['promote the Ollama NeuVector process profile to Protect', 'neuvector-protect'],
    ['needs a new PSA exemption for ai-chat', 'psa'],
    ['send traces to a new third-party service', 'sub-processor'],
    ['move to Rancher 2.16', 'support-line'],
    ['up-tier the data to hold client records', 'data-tier'],
    ['open a port forward on the home router', 'exposure'],
  ])('reads "%s" as %s even when the table names nothing', (gap, key) => {
    const g = guard(row({ gap }));

    expect(g.needsTriage).toBe(true);
    expect(g.reasons).toContainEqual({ key, detected: true });
    expect(fixKind(row({ gap }))).toBe('escalate');
  });

  it('leaves ordinary gaps alone, including ones that only mention PSA or NeuVector', () => {
    [
      'no admission rule against binding a model pod to a powerful ServiceAccount',
      'PSA labels on every workload namespace are read from Git',
      'NeuVector rule declared, no status to read',
      'models are pulled by tag, not pinned by digest or signature',
    ].forEach((gap) => expect(guard(row({ gap })).needsTriage).toBe(false));
  });

  it('a checklist row that touches the list still reads Needs triage', () => {
    expect(fixKind(row({
      gap:    'expose the box beyond the LAN',
      remedy: {
        item: '', fix: 'checklist', proof: [], doneWhen: 'a; b', escalation: null
      }
    }))).toBe('escalate');
  });
});

describe('brief builder', () => {
  it('carries the gap, the risk, resolved files only, the gates and a done line', () => {
    const b = buildBrief(row(), doc)!;

    expect(b).toMatchObject({
      id: 'C99', code: 'LLM04:2026', name: 'Supply Chain', id2025: 'LLM03:2025', item: 'no image build-and-sign workflow yet', kind: 'pr', rowGates: true
    });
    expect(b.files).toEqual(['policies/a.yaml']);
    expect(b.gates.map((g) => g.id)).toEqual(['G-ONE', 'G-TWO']);
    expect(b.doneWhen.length).toBeGreaterThan(10);
    expect(buildBrief(row({ gap: '' }), doc)).toBeNull();
  });

  it('prefers the proof gates the Remediation table names, and lists unknown ids', () => {
    const b = buildBrief(row({
      remedy: {
        item: '', fix: 'pr', proof: ['G-TWO', 'G-NOPE'], doneWhen: 'Done.', escalation: null
      }
    }), doc)!;

    expect(b.rowGates).toBe(false);
    expect(b.gates.map((g) => g.id)).toEqual(['G-TWO']);
    expect(b.unknownGates).toEqual(['G-NOPE']);
    expect(b.doneWhen).toBe('Done.');
  });

  it('expands "X-1 to 3" gate ranges', () => {
    const info = Object.fromEntries([1, 2, 3].map((n) => [`G-BP-${ n }`, {
      title: '', command: `c${ n }`, passWhen: ''
    }]));
    const b = buildBrief(row({ gates: ['G-BP-1 to 3'], gateInfo: info }), doc)!;

    expect(b.gates.map((g) => g.id)).toEqual(['G-BP-1', 'G-BP-2', 'G-BP-3']);
  });

  it('splits a checklist row into steps', () => {
    expect(buildBrief(sample('C14'), doc)!.checklist).toEqual(['Add a ruleset on main that requires a pull request', 'require the validate check', 'record the change in the decision log']);
  });

  it('copes with a map from before 0.3.0 (no gateInfo, no remedy)', () => {
    const b = buildBrief(row({ gateInfo: undefined }), doc)!;

    expect(b.gates).toEqual([]);
    expect(b.unknownGates).toEqual(['G-ONE', 'G-TWO']);
  });
});

describe('copied text', () => {
  const b = buildBrief(row(), doc)!;

  it('the Claude Code prompt names the lab, a branch, validate.sh to 0 FAIL, a PR and the gates after merge', () => {
    const p = claudePrompt(b);

    expect(p).toContain('~/aegis/repos/r620-suse-ai-lab');
    expect(p).toContain('aaaaaaa');
    expect(p).toMatch(/branch from main, for example fix\/c99-supply-chain/);
    expect(p).toContain('scripts/validate.sh until it reports 0 FAIL');
    expect(p).toContain('Open a pull request');
    expect(p).toContain('run G-ONE, G-TWO');
    expect(p).toContain('policies/a.yaml');
    expect(p).not.toContain('policies/missing.yaml');
  });

  it('with no gate, the prompt says to add one', () => {
    expect(claudePrompt(buildBrief(row({ gates: [] }), doc)!)).toContain('Add a gate for this to docs/gates.md');
  });

  it('gate commands keep pipes and pass conditions', () => {
    const t = gateCommands(b);

    expect(t).toContain('# G-TWO Two\nkubectl get two | grep x\n# Pass when: two is there');
    expect(gateCommands(buildBrief(row({ gates: [] }), doc)!)).toContain('No gate');
  });

  it('the triage note says why, in words', () => {
    const n = triageNote(buildBrief(row({ gap: 'promote the NeuVector rule to Protect' }), doc)!);

    expect(n).toContain('Why it needs triage');
    expect(n).toContain('promoting a NeuVector rule or process profile to Protect');
  });

  it('Liz gets a question that asks her not to change anything, and a label without spaces', () => {
    expect(lizQuestion(b)).toMatch(/Do not apply or change anything/);
    const c = lizContext(b);

    expect(c.valueLabel).toBe('Control-C99');
    expect(/\s/.test(c.valueLabel)).toBe(false);
    expect(c.value).toMatchObject({ row: 'C99', gates: ['G-ONE', 'G-TWO'] });
  });
});
