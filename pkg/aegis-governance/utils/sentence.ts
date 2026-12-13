/**
 * The one plain sentence under each control on the Controls page (0.5.0), and
 * the short form of an open gap. Built only from what the row already holds:
 * the live chips and the matrix text.
 */
import type { ResolvedObject, ResolvedRow } from './ledger';
import { COPY } from './copy';
import { rowStatus, toneTally } from './rank';

export const GAP_MAX = 90;

/** The matrix writes gaps in lower case ("no model card yet"); a sentence starts with a capital. */
const upperFirst = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : t);

/**
 * The first clause of a gap (up to the first ". ", ";", " (" or dash) cut to at most
 * `max` characters on a word boundary. No trailing full stop: callers add one.
 */
export function gapClause(text: string, max = GAP_MAX): string {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  const first = clean.split(/(?<=\.)\s|;\s*|\s\(|\s*\u2014\s*/)[0].replace(/[.\s]+$/, '');

  if (first.length <= max) {
    return upperFirst(first);
  }
  const cut = first.slice(0, max + 1);
  const at = cut.lastIndexOf(' ');
  const head = (at > 0 ? cut.slice(0, at) : first.slice(0, max)).replace(/[,:;\s]+$/, '');

  return `${ upperFirst(head) }...`;
}

/** The gap text a row shows: the Remediation item when there is one, else the matrix gap. */
export function gapText(r: ResolvedRow): string {
  return (r.row.remedy?.item || r.row.gap || '').trim();
}

function capital(v: string): string {
  return v === 'true' || v === 'false' ? v[0].toUpperCase() + v.slice(1) : v;
}

/** "AgentgatewayPolicy policy-guardrails reports Accepted False." for the first failing object. */
export function failingClause(o: ResolvedObject): string {
  const bad = o.chip.facts.find((f) => f.tone === 'error');
  const what = bad ? `${ bad.label } ${ capital(bad.value) }` : o.chip.text;

  return COPY.sentence.failing(o.ref.kind, o.ref.name, what);
}

/** The second line of a control row. */
export function rowSentence(r: ResolvedRow): string {
  const status = rowStatus(r);
  const t = toneTally(r);
  const m = r.objects.length;
  let lead: string;

  if (r.row.noClusterControl) {
    lead = COPY.sentence.byNature;
  } else if (status === 'failing') {
    lead = failingClause(r.objects.find((o) => o.chip.tone === 'error') as ResolvedObject);
  } else if (status === 'settling') {
    lead = COPY.sentence.settling(t.warn, m);
  } else if (status === 'nodata') {
    lead = m ? COPY.sentence.noData(t.none, m) : COPY.sentence.noObjects;
  } else if (status === 'set') {
    lead = COPY.sentence.set(t.info, m);
  } else {
    lead = COPY.sentence.inForce(t.ok, m, t.info);
  }
  const gap = gapText(r);

  return gap ? `${ lead } ${ COPY.sentence.gap(gapClause(gap)) }` : lead;
}

/** The figure at the right of a row: "4 of 5 in force", or "3 of 3 set in Git" for a row with nothing green. */
export function rowFigure(r: ResolvedRow): { n: number; m: number; text: string; set: boolean } {
  const t = toneTally(r);
  const m = r.objects.length;
  const set = t.ok === 0 && t.info > 0;
  const n = set ? t.info : t.ok;

  return {
    n, m, set, text: set ? COPY.row.figureSet(n, m) : COPY.row.figure(n, m)
  };
}
