/**
 * Pure helpers behind the 0.2.0 Ledger layout: the posture ring's geometry,
 * each row's chip mix, the layer an object belongs to, row groups and the
 * filters the page keeps in its URL query. No store, no Vue.
 */
import { Tone, TYPES } from '../types';
import type { ResolvedObject, ResolvedRow } from './ledger';

export const TONES: Tone[] = ['ok', 'info', 'warn', 'error', 'none'];

/* ---------- ring ---------- */

const rad = (deg: number) => (deg * Math.PI) / 180;
const pt = (cx: number, cy: number, r: number, deg: number) => {
  const a = rad(deg - 90);

  return `${ +(cx + r * Math.cos(a)).toFixed(2) } ${ +(cy + r * Math.sin(a)).toFixed(2) }`;
};

/**
 * SVG path of one annular segment from angle a0 to a1 (degrees, 0 at twelve
 * o'clock, clockwise).
 */
export function arcPath(cx: number, cy: number, rOuter: number, rInner: number, a0: number, a1: number): string {
  const large = a1 - a0 > 180 ? 1 : 0;

  return [
    `M ${ pt(cx, cy, rOuter, a0) }`,
    `A ${ rOuter } ${ rOuter } 0 ${ large } 1 ${ pt(cx, cy, rOuter, a1) }`,
    `L ${ pt(cx, cy, rInner, a1) }`,
    `A ${ rInner } ${ rInner } 0 ${ large } 0 ${ pt(cx, cy, rInner, a0) }`,
    'Z',
  ].join(' ');
}

export interface RingSegment {
  index: number;
  a0: number;
  a1: number;
  mid: number;
  d: string;
  /** Where the segment's label sits, outside the ring. */
  label: { x: number; y: number };
}

/** n equal segments in row order, starting at twelve o'clock, with a gap between each. */
export function ringSegments(n: number, size = 240, thickness = 30, gapDeg = 3): RingSegment[] {
  if (n <= 0) {
    return [];
  }
  const c = size / 2;
  const rOuter = c - 22;
  const rInner = rOuter - thickness;
  const step = 360 / n;

  return Array.from({ length: n }, (_, i) => {
    const a0 = i * step + gapDeg / 2;
    const a1 = (i + 1) * step - gapDeg / 2;
    const mid = (a0 + a1) / 2;
    const [x, y] = pt(c, c, rOuter + 12, mid).split(' ').map(Number);

    return {
      index: i, a0, a1, mid, d: arcPath(c, c, rOuter, rInner, a0, a1), label: { x, y }
    };
  });
}

/* ---------- chip mix ---------- */

export type Mix = Record<Tone, number>;

export function mixOf(objects: { chip: { tone: Tone } }[]): Mix {
  const m: Mix = {
    ok: 0, info: 0, warn: 0, error: 0, none: 0
  };

  objects.forEach((o) => {
    m[o.chip.tone]++;
  });

  return m;
}

/** Stacked bar segments for a mix, in tone order, as fractions of the total. */
export function mixSegments(m: Mix): { tone: Tone; n: number; x: number; w: number }[] {
  const total = TONES.reduce((s, t) => s + m[t], 0);
  let x = 0;

  if (!total) {
    return [];
  }

  return TONES.filter((t) => m[t]).map((t) => {
    const w = m[t] / total;
    const seg = {
      tone: t, n: m[t], x, w
    };

    x += w;

    return seg;
  });
}

/* ---------- layers ---------- */

export type Layer = 'agentgateway' | 'kubewarden' | 'neuvector' | 'k3k' | 'fleet' | 'cis' | 'other';

export const LAYERS: Exclude<Layer, 'other'>[] = ['agentgateway', 'kubewarden', 'neuvector', 'k3k', 'fleet', 'cis'];

export function layerOf(type: string): Layer {
  if (type === TYPES.AGPOL) {
    return 'agentgateway';
  }
  if (type === TYPES.CAP || type === TYPES.CAPG) {
    return 'kubewarden';
  }
  if (type.startsWith('neuvector.com.')) {
    return 'neuvector';
  }
  if (type === TYPES.K3K_VCP || type === TYPES.K3K_CLUSTER || type === TYPES.RESOURCE_QUOTA) {
    return 'k3k';
  }
  if (type === TYPES.GIT_REPO || type === TYPES.BUNDLE) {
    return 'fleet';
  }
  if (type === TYPES.CLUSTER_SCAN) {
    return 'cis';
  }

  return 'other';
}

/** A row's objects grouped by layer, in LAYERS order, empty layers left out. */
export function byLayer(objects: ResolvedObject[]): { layer: Layer; objects: ResolvedObject[] }[] {
  const order: Layer[] = [...LAYERS, 'other'];

  return order
    .map((layer) => ({ layer, objects: objects.filter((o) => layerOf(o.ref.type) === layer) }))
    .filter((g) => g.objects.length);
}

export interface MatrixCell {
  layer: Layer;
  objects: ResolvedObject[];
  mix: Mix;
}

/** One cell per row and layer, plus a total per layer for the column heads. */
export function layerMatrix(rows: ResolvedRow[]): { rows: { row: ResolvedRow; cells: MatrixCell[] }[]; totals: Record<string, { objects: number; rows: number }> } {
  const totals: Record<string, { objects: number; rows: number }> = {};

  LAYERS.forEach((l) => {
    totals[l] = { objects: 0, rows: 0 };
  });
  const out = rows.map((row) => ({
    row,
    cells: LAYERS.map((layer) => {
      const objects = row.objects.filter((o) => layerOf(o.ref.type) === layer);

      if (objects.length) {
        totals[layer].objects += objects.length;
        totals[layer].rows++;
      }

      return {
        layer, objects, mix: mixOf(objects)
      };
    }),
  }));

  return { rows: out, totals };
}

/* ---------- rows ---------- */

const RISK_CODE = /^(LLM\d{2}:\d{4})\s+(.*)$/;

/** "LLM01:2026 Prompt Injection" gives { code: 'LLM01:2026', name: 'Prompt Injection' }. */
export function riskParts(risk: string): { code: string; name: string } {
  const m = RISK_CODE.exec(risk || '');

  return m ? { code: m[1], name: m[2] } : { code: '', name: risk || '' };
}

export type Group = 'owasp' | 'platform';

export function groupOf(risk: string): Group {
  return RISK_CODE.test(risk || '') ? 'owasp' : 'platform';
}

/* ---------- filters ---------- */

export interface Filters {
  tones: Tone[];
  layer: Layer | null;
  gap: boolean;
  q: string;
}

export const NO_FILTERS: Filters = {
  tones: [], layer: null, gap: false, q: ''
};

const one = (v: unknown): string => (Array.isArray(v) ? String(v[0] ?? '') : v === undefined || v === null ? '' : String(v));

/** Read filters from a route query; anything unknown is dropped. */
export function filtersFromQuery(query: Record<string, unknown> = {}): Filters {
  const tones = one(query.tone).split(',').filter((t): t is Tone => (TONES as string[]).includes(t));
  const layer = one(query.layer);

  return {
    tones,
    layer: ([...LAYERS, 'other'] as string[]).includes(layer) ? layer as Layer : null,
    gap:   one(query.gap) === '1',
    q:     one(query.q).slice(0, 80),
  };
}

/** The query keys for a set of filters; empty filters give no key. */
export function filtersToQuery(f: Filters): Record<string, string | undefined> {
  return {
    tone:  f.tones.length ? f.tones.join(',') : undefined,
    layer: f.layer || undefined,
    gap:   f.gap ? '1' : undefined,
    q:     f.q || undefined,
  };
}

export function isFiltered(f: Filters): boolean {
  return !!(f.tones.length || f.layer || f.gap || f.q);
}

function haystack(r: ResolvedRow): string {
  return [
    r.row.id, r.row.risk, r.row.id2025, r.row.beat, r.row.gap,
    ...r.objects.flatMap((o) => [o.ref.name, o.ref.namespace || '', o.ref.kind, o.chip.text]),
  ].join(' ').toLowerCase();
}

export function matches(r: ResolvedRow, f: Filters): boolean {
  if (f.tones.length && !f.tones.includes(r.tone)) {
    return false;
  }
  if (f.layer && !r.objects.some((o) => layerOf(o.ref.type) === f.layer)) {
    return false;
  }
  if (f.gap && !(r.row.gap || '').trim()) {
    return false;
  }
  if (f.q && !haystack(r).includes(f.q.toLowerCase().trim())) {
    return false;
  }

  return true;
}

/** Ids of the rows next to `id` in the list given, for the drawer's previous and next buttons. */
export function neighbours(ids: string[], id: string): { prev: string | null; next: string | null } {
  const i = ids.indexOf(id);

  if (i < 0) {
    return { prev: null, next: null };
  }

  return { prev: i > 0 ? ids[i - 1] : null, next: i < ids.length - 1 ? ids[i + 1] : null };
}

/** Width fraction for a quota bar, clamped to 0..1; undefined when used or hard is unknown. */
export function barFraction(used?: number, hard?: number): number | undefined {
  if (used === undefined || hard === undefined) {
    return undefined;
  }
  if (hard <= 0) {
    return used > 0 ? 1 : 0;
  }

  return Math.max(0, Math.min(1, used / hard));
}
