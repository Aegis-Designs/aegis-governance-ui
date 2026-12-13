/**
 * Status words, groups and triage order for the Controls page (0.5.0). Pure:
 * no store, no Vue. A row's status comes only from its tone (utils/chip.ts
 * rowTone), so nothing here reads more than 0.4.0 did; it only renames and
 * orders.
 *
 *   tone error -> Failing    "Rancher reports a problem."
 *   tone warn  -> Settling   "Applied, still catching up."
 *   tone none  -> No data    "Could not be read."
 *   tone ok    -> In force   "Rancher reports it active."
 *   tone info  -> Set in Git "Defined in Git; the object has no status to read."
 *
 * A row the matrix marks "none in the cluster, by nature" has nothing to read,
 * so it is Set in Git, never No data. An open gap is not a sixth status: a row
 * with a gap and nothing failing, settling or unread lands in the Open gap group.
 */
import { Tone } from '../types';
import type { ResolvedRow } from './ledger';
import { fixKind, hasFix } from './remedy';

export type Status = 'failing' | 'settling' | 'nodata' | 'inforce' | 'set';
export type Group = Status | 'gap';

/** Group order on the page, worst first. Empty groups are hidden. */
export const GROUP_ORDER: Group[] = ['failing', 'settling', 'nodata', 'gap', 'inforce', 'set'];

export const STATUS_TONE: Record<Status, Tone> = {
  failing: 'error', settling: 'warn', nodata: 'none', inforce: 'ok', set: 'info'
};

const TONE_STATUS: Record<Tone, Status> = {
  error: 'failing', warn: 'settling', none: 'nodata', ok: 'inforce', info: 'set'
};

export function rowStatus(r: ResolvedRow): Status {
  if (r.row.noClusterControl) {
    return 'set';
  }

  return TONE_STATUS[r.tone] || 'nodata';
}

/** A row has an open gap when the matrix names one, or gives it a Remediation entry. */
export function openGap(r: ResolvedRow): boolean {
  return hasFix(r.row);
}

/** True for a gap whose fix is on the escalation list (it reads "Needs triage"). */
export function needsTriage(r: ResolvedRow): boolean {
  return fixKind(r.row) === 'escalate';
}

export function groupOf(r: ResolvedRow): Group {
  const s = rowStatus(r);

  if (s === 'failing' || s === 'settling' || s === 'nodata') {
    return s;
  }

  return openGap(r) ? 'gap' : s;
}

/** Order inside a group: Needs triage first among gaps, then the map's own order. */
function rank(r: ResolvedRow): number {
  const g = GROUP_ORDER.indexOf(groupOf(r));

  return g * 2 + (g === GROUP_ORDER.indexOf('gap') && !needsTriage(r) ? 1 : 0);
}

/** Worst first. Stable: rows that tie keep the map's order. */
export function sortForTriage(rows: ResolvedRow[]): ResolvedRow[] {
  return rows
    .map((r, i) => ({
      r, i, k: rank(r)
    }))
    .sort((a, b) => a.k - b.k || a.i - b.i)
    .map((x) => x.r);
}

export interface RowGroup {
  key: Group;
  rows: ResolvedRow[];
}

/** Rows in triage order, grouped; empty groups left out. */
export function groupRows(rows: ResolvedRow[]): RowGroup[] {
  const sorted = sortForTriage(rows);

  return GROUP_ORDER
    .map((key) => ({ key, rows: sorted.filter((r) => groupOf(r) === key) }))
    .filter((g) => g.rows.length);
}

export function groupCounts(rows: ResolvedRow[]): Record<Group, number> {
  const out = {
    failing: 0, settling: 0, nodata: 0, gap: 0, inforce: 0, set: 0
  } as Record<Group, number>;

  rows.forEach((r) => {
    out[groupOf(r)]++;
  });

  return out;
}

export type Pressing =
  | { kind: Group; row: ResolvedRow }
  | { kind: 'clear'; good: number; total: number };

/**
 * The one thing that needs you: the worst row, or a clear line. Failing beats
 * Settling beats No data beats an open gap (Needs triage first).
 */
export function mostPressing(rows: ResolvedRow[]): Pressing {
  const top = sortForTriage(rows)[0];

  if (top) {
    const g = groupOf(top);

    if (g !== 'inforce' && g !== 'set') {
      return { kind: g, row: top };
    }
  }

  return {
    kind: 'clear', good: rows.filter((r) => ['inforce', 'set'].includes(groupOf(r))).length, total: rows.length
  };
}

/** How many objects of a row read each tone. */
export function toneTally(r: ResolvedRow): Record<Tone, number> {
  const out: Record<Tone, number> = {
    ok: 0, info: 0, warn: 0, error: 0, none: 0
  };

  r.objects.forEach((o) => {
    out[o.chip.tone]++;
  });

  return out;
}

/* ---------- filters (kept in the URL: ?status= and ?q=) ---------- */

export interface ListFilter {
  status: Group | null;
  q: string;
}

const one = (v: unknown): string => (Array.isArray(v) ? String(v[0] ?? '') : v === undefined || v === null ? '' : String(v));

export function filterFromQuery(query: Record<string, unknown> = {}): ListFilter {
  const status = one(query.status);

  return {
    status: (GROUP_ORDER as string[]).includes(status) ? status as Group : null,
    q:      one(query.q).slice(0, 80),
  };
}

export function filterToQuery(f: ListFilter): Record<string, string | undefined> {
  return { status: f.status || undefined, q: f.q || undefined };
}

/** Text a filter matches: what the row shows (name, code, id, gap) and its object names. */
function haystack(r: ResolvedRow, name: string): string {
  return [
    r.row.id, r.row.risk, name, r.row.gap, r.row.remedy?.item || '',
    ...r.objects.flatMap((o) => [o.ref.name, o.ref.namespace || '', o.ref.kind]),
  ].join(' ').toLowerCase();
}

export function matchesFilter(r: ResolvedRow, f: ListFilter, name = ''): boolean {
  if (f.status && groupOf(r) !== f.status) {
    return false;
  }

  return !f.q || haystack(r, name).includes(f.q.toLowerCase().trim());
}
