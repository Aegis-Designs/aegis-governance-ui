/**
 * Level 1 remediation: the "How to fix" brief for a control and the text its
 * buttons copy. These are pure functions (utils/actions.ts does the clipboard and
 * Liz). Nothing here writes to the cluster or the repo; the brief only tells a person (or Claude Code, or
 * Liz) what the fix is and how to prove it.
 *
 * The escalation guard follows the escalation list in the lab repo's CLAUDE.md
 * (the items that need sign-off before a PR). The map's Remediation table names the item; on top of that the
 * guard reads the open item, gap and done-when text for the same topics, so a
 * row the table misses still reads "Needs triage" rather than offering a PR.
 */
import {
  ControlRow, ControlsDoc, Escalation, FixKind, GateInfo
} from '../types';
import { COPY } from './copy';
import { riskParts } from './posture';

export const LAB_DIR = '~/aegis/repos/r620-suse-ai-lab';

const DETECT: { key: Escalation; re: RegExp }[] = [
  { key: 'neuvector-protect', re: /\bNeuVector\b[^.]*\b(to|in) Protect\b|\bProtect\b[^.]*\bNeuVector\b/i },
  { key: 'psa', re: /\b(PSA|PodSecurity|pod security)\b[^.]*\b(exemption|deviation|privileged)\b|\bnew PSA exemption\b/i },
  { key: 'sub-processor', re: /\b(sub-?processor|new third[- ]party service)\b/i },
  { key: 'support-line', re: /\b(Rancher 2\.(1[6-9]|[2-9]\d)|RKE2 v1\.(3[7-9]|[4-9]\d)|k3k 1\.([3-9]|\d\d))\b|\bsupport line\b/i },
  { key: 'data-tier', re: /\bup-?tier\w*\b|\bT[34] data\b/i },
  { key: 'exposure', re: /\bbeyond the LAN\b|\bport forward\w*\b|\bexpos\w+ (it |the box )?to the internet\b/i },
];

export interface Guard {
  needsTriage: boolean;
  /** Each escalation item the fix touches, and whether the map named it or the text did. */
  reasons: { key: Escalation; detected: boolean }[];
}

/** Does the fix for this row touch the CLAUDE.md escalation list? */
export function guard(row: ControlRow): Guard {
  const reasons: Guard['reasons'] = [];
  const named = row.remedy?.escalation;

  if (named) {
    reasons.push({ key: named, detected: false });
  }
  const text = [row.remedy?.item, row.gap, row.remedy?.doneWhen].filter(Boolean).join(' ');

  DETECT.forEach(({ key, re }) => {
    if (re.test(text) && !reasons.some((r) => r.key === key)) {
      reasons.push({ key, detected: true });
    }
  });

  return { needsTriage: reasons.length > 0, reasons };
}

/** A row gets a "Fix this" button when it has a gap or a Remediation entry. */
export function hasFix(row: ControlRow): boolean {
  return !!((row.gap || '').trim() || row.remedy);
}

export function fixKind(row: ControlRow): FixKind | null {
  if (!hasFix(row)) {
    return null;
  }
  if (guard(row).needsTriage) {
    return 'escalate';
  }

  return row.remedy?.fix === 'checklist' ? 'checklist' : 'pr';
}

export interface BriefGate extends GateInfo {
  id: string;
}

export interface Brief {
  id: string;
  risk: string;
  code: string;
  name: string;
  id2025: string;
  item: string;
  kind: FixKind;
  guard: Guard;
  files: string[];
  /** Proof gates when the Remediation table names some, else every gate the row cites. */
  gates: BriefGate[];
  /** True when the gates are the row's own, not proof gates named for this fix. */
  rowGates: boolean;
  /** Gate ids the row names that docs/gates.md did not have (or an old map without gate detail). */
  unknownGates: string[];
  doneWhen: string;
  checklist: string[];
  commit: string;
  repo: string;
}

function gatesFor(ids: string[], info: Record<string, GateInfo> | undefined): { gates: BriefGate[]; unknown: string[] } {
  const gates: BriefGate[] = [];
  const unknown: string[] = [];

  ids.forEach((id) => {
    const g = info?.[id];

    if (g) {
      gates.push({ id, ...g });
    } else {
      unknown.push(id);
    }
  });

  return { gates, unknown };
}

export function buildBrief(row: ControlRow, doc: Pick<ControlsDoc, 'source'> | null): Brief | null {
  const kind = fixKind(row);

  if (!kind) {
    return null;
  }
  const parts = riskParts(row.risk);
  const proof = row.remedy?.proof || [];
  const rowGates = !proof.length;
  const ids = rowGates ? row.gates.filter((g) => g && g !== 'n/a') : proof;
  // An open-ended id such as "G-KW-BP-1 to 5" is expanded by the generator into gateInfo keys.
  const expanded = ids.flatMap((id) => {
    const m = /^(.*?)(\d+) to (\d+)$/.exec(id);

    return m ? Array.from({ length: Math.min(50, Number(m[3]) - Number(m[2]) + 1) }, (_, k) => `${ m[1] }${ Number(m[2]) + k }`) : [id];
  });
  const { gates, unknown } = gatesFor(expanded, row.gateInfo);
  const doneWhen = row.remedy?.doneWhen || COPY.fix.defaultDone;

  return {
    id:           row.id,
    risk:         row.risk,
    code:         parts.code,
    name:         parts.name,
    id2025:       row.id2025 && row.id2025 !== 'n/a' ? row.id2025 : '',
    item:         row.remedy?.item || row.gap || '',
    kind,
    guard:        guard(row),
    files:        (row.files || []).filter((f) => f.resolved).map((f) => f.path),
    gates,
    rowGates,
    unknownGates: unknown,
    doneWhen,
    checklist:    kind === 'checklist' ? doneWhen.split(/;\s*/).map((s) => s.trim()).filter(Boolean) : [],
    commit:       doc?.source?.commit || '',
    repo:         doc?.source?.repo || '',
  };
}

function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
}

function header(b: Brief): string[] {
  return [
    `Control ${ b.id }: ${ b.risk }${ b.id2025 ? ` (2025: ${ b.id2025 })` : '' }`,
    `Open item: ${ b.item }`,
    `Done when: ${ b.doneWhen }`,
  ];
}

/** The prompt "Copy to fix" puts on the clipboard, for Claude Code. Only for a PR fix. */
export function claudePrompt(b: Brief): string {
  const gateLine = b.gates.length ? b.gates.map((g) => g.id).join(', ') : '';
  const lines = [
    `Work in ${ LAB_DIR }${ b.repo ? ` (${ b.repo })` : '' }, starting from main${ b.commit ? ` (AI Governance read the matrix at ${ b.commit.slice(0, 7) })` : '' }.`,
    '',
    ...header(b),
    '',
    'Files this row names:',
    ...(b.files.length ? b.files.map((f) => `- ${ f }`) : ['- none; the change adds new files']),
    '',
    b.gates.length ? `Gates that prove the fix (docs/gates.md): ${ gateLine }` : 'No gate in docs/gates.md covers this yet.',
    '',
    'Steps:',
    '1. Read CLAUDE.md, docs/contract.md and docs/exceptions.md first.',
    `2. Create a branch from main, for example fix/${ b.id.toLowerCase() }-${ slug(b.name) }.`,
    '3. Make the change. Keep each file\'s header comment and its sources current, and mark anything you could not confirm with # UNVERIFIED.',
    '4. Run scripts/validate.sh until it reports 0 FAIL.',
    '5. Open a pull request. CI runs the same script, and the code owner merges.',
    b.gates.length ? `6. After the merge, once Fleet has applied it, run ${ gateLine } and record the result in docs/gates.md.` : '6. Add a gate for this to docs/gates.md in the same PR, and run it after the merge.',
    '',
    'Stop and get sign-off first if the change touches anything on the escalation list in CLAUDE.md.',
  ];

  return lines.join('\n');
}

/** What "Copy for triage" copies when the fix needs sign-off. */
export function triageNote(b: Brief): string {
  return [
    ...header(b),
    '',
    'Why it needs triage:',
    ...b.guard.reasons.map((r) => `- ${ COPY.fix.escalation[r.key] }`),
    ...(b.gates.length ? ['', `Gates: ${ b.gates.map((g) => g.id).join(', ') }`] : []),
  ].join('\n');
}

/** What "Copy gate command" copies: each gate's command and pass condition. */
export function gateCommands(b: Brief): string {
  if (!b.gates.length) {
    return `${ b.id }: ${ COPY.fix.noGate }`;
  }

  return b.gates.map((g) => [
    `# ${ g.id }${ g.title ? ` ${ g.title }` : '' }`,
    g.command,
    `# Pass when: ${ g.passWhen }`,
  ].join('\n')).join('\n\n');
}

/** The question "Ask Liz about this row" puts in Liz's input box. */
export function lizQuestion(b: Brief): string {
  return [
    `AI Governance control ${ b.id }, ${ b.risk }.`,
    `Open item: ${ b.item }`,
    `Done when: ${ b.doneWhen }`,
    'Explain what this means for the cluster, which objects a fix would change, and show the YAML diff you would suggest. Do not apply or change anything.',
  ].join('\n');
}

/** The ui-context entry Liz shows as context while the brief is open. */
export function lizContext(b: Brief): { tag: string; value: object; valueLabel: string; description: string } {
  return {
    tag:         'aegis-governance-control',
    value:       {
      row: b.id, risk: b.risk, openItem: b.item, doneWhen: b.doneWhen, files: b.files, gates: b.gates.map((g) => g.id)
    },
    // Liz drops a label with whitespace in it (rancher-ai-ui 1.1.1 utils/context.ts).
    valueLabel:  `Control-${ b.id }`,
    description: 'AI Governance control',
  };
}
