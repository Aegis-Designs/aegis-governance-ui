/**
 * Join controls.json (static, from Git at a pinned commit) with live objects.
 * controls.json only says which objects a row names. Every mode and status comes
 * from the live object.
 */
import {
  Chip, ControlObject, ControlRow, ControlsDoc, KObj, MAP_TYPES, Tone, TypeState, TYPES
} from '../types';
import { deriveChip, rowTone } from './chip';
import { bindingChip, bindingsFor, TenantBinding } from './tenants';
import { auditByPolicy, auditFor } from './audit';
import { COPY } from './copy';
import sampleControls from '../data/sample-controls.json';

/** Fixture mode only: a made-up map with the same shape as a generated one. */
export const SAMPLE_CONTROLS = sampleControls as unknown as ControlsDoc;

/**
 * Parse and check the ConfigMap's controls.json. Returns null for anything that
 * is not a map this version can read, so a bad map renders grey, not guessed.
 */
export function parseControls(text: unknown): ControlsDoc | null {
  if (typeof text !== 'string' || !text.trim()) {
    return null;
  }
  let doc: any;

  try {
    doc = JSON.parse(text);
  } catch (e) {
    return null;
  }
  const okRow = (r: any) => r && typeof r.id === 'string' && typeof r.risk === 'string' && Array.isArray(r.objects) && Array.isArray(r.files) && Array.isArray(r.gates) &&
    r.objects.every((o: any) => o && typeof o.type === 'string' && typeof o.name === 'string');

  if (!doc || !doc.source || !/^[0-9a-f]{40}$/.test(doc.source.commit || '') || !Array.isArray(doc.rows) || !doc.rows.length || !doc.rows.every(okRow)) {
    return null;
  }

  return doc as ControlsDoc;
}

/** GitHub web URL of the repo the map was generated from, or null. */
export function repoUrl(doc: ControlsDoc | null): string | null {
  const repo = doc?.source?.repo;

  return repo && /^[\w.-]+\/[\w.-]+$/.test(repo) ? `https://github.com/${ repo }` : null;
}

export type ListFn = (type: string) => KObj[] | null;
export type StateFn = (type: string) => TypeState | undefined;

export function sameObject(ref: ControlObject, obj: KObj): boolean {
  return obj.metadata?.name === ref.name && (ref.namespace ? obj.metadata?.namespace === ref.namespace : !obj.metadata?.namespace);
}

export function findLive(ref: ControlObject, list: ListFn): KObj | undefined {
  const items = list(ref.type);

  return items ? items.find((o) => sameObject(ref, o)) : undefined;
}

export interface ResolvedObject {
  ref: ControlObject;
  obj?: KObj;
  chip: Chip;
  /** The tenant binding behind a derived quota chip. */
  tenant?: TenantBinding;
  /** Not named by controls.json; found live from an object it names. */
  derived?: boolean;
  /** Set on the grey placeholder of a VirtualClusterPolicy no namespace is bound to. */
  unbound?: string;
  /** Set on the grey placeholder shown while tenant lists cannot be read. */
  notRead?: boolean;
}

export interface ResolvedRow {
  row: ControlRow;
  objects: ResolvedObject[];
  tone: Tone;
}

function listsState(state: StateFn, types: string[]): 'ready' | 'loading' | 'missing' {
  const st = types.map((t) => state(t));

  if (st.some((s) => s === 'missing' || s === 'error')) {
    return 'missing';
  }

  return st.every((s) => s === 'ready') ? 'ready' : 'loading';
}

/**
 * Additions to a row: a chip per tenant namespace bound to each
 * VirtualClusterPolicy, and openreports audit counts as facts on Kubewarden
 * chips. Audit counts never change a chip's tone.
 */
function extend(objects: ResolvedObject[], list: ListFn, state: StateFn): ResolvedObject[] {
  const reports = list(TYPES.REPORT);
  const audit = state(TYPES.REPORT) === 'ready' ? auditByPolicy(reports) : {};
  const out: ResolvedObject[] = [];
  const tenantTypes = [TYPES.NAMESPACE, TYPES.RESOURCE_QUOTA, TYPES.LIMIT_RANGE, TYPES.K3K_CLUSTER];
  const lists = {
    namespaces:  list(TYPES.NAMESPACE),
    quotas:      list(TYPES.RESOURCE_QUOTA),
    limitRanges: list(TYPES.LIMIT_RANGE),
    clusters:    list(TYPES.K3K_CLUSTER),
  };

  for (const o of objects) {
    if ((o.ref.type === TYPES.CAP || o.ref.type === TYPES.CAPG) && o.obj) {
      const a = auditFor(audit, o.ref.type, o.ref.name);

      if (a) {
        o.chip = {
          ...o.chip,
          facts: [
            ...o.chip.facts,
            { label: COPY.audit.fact, value: COPY.audit.counts(a.fail, a.pass) },
            ...(a.failNamespaces.length ? [{ label: COPY.audit.failIn, value: a.failNamespaces.join(', ') }] : []),
          ],
        };
      }
    }
    out.push(o);
    if (o.ref.type === TYPES.K3K_VCP && o.obj) {
      const ls = listsState(state, tenantTypes);
      const bindings = ls === 'ready' ? bindingsFor(o.ref.name, lists) : [];

      for (const b of bindings) {
        out.push({
          ref: {
            type: TYPES.RESOURCE_QUOTA, kind: 'ResourceQuota', name: b.quota?.metadata?.name || b.namespace, namespace: b.namespace, file: o.ref.file
          },
          obj:     b.quota,
          chip:    bindingChip(b, true),
          tenant:  b,
          derived: true,
        });
      }
      if (ls !== 'ready' || !bindings.length) {
        out.push({
          ref: {
            type: TYPES.RESOURCE_QUOTA, kind: 'ResourceQuota', name: `${ o.ref.name } quota`, namespace: null, file: o.ref.file
          },
          chip: ls === 'ready' ? {
            tone: 'none', text: COPY.tenant.unbound, facts: [], missing: 'object'
          } : bindingChip({
            namespace: '', lines: [], mismatch: false
          }, ls),
          derived: true,
          unbound: ls === 'ready' ? o.ref.name : undefined,
          notRead: ls !== 'ready',
        });
      }
    }
  }

  return out;
}

/** True for a type a control map may name (D-79). Anything else is never listed. */
export function mapTypeAllowed(type: string): boolean {
  return MAP_TYPES.includes(type);
}

export function resolveRow(row: ControlRow, list: ListFn, state: StateFn): ResolvedRow {
  const objects = extend(row.objects.map((ref) => {
    // A type off the allowlist reads as "type not found", and its list is never asked for.
    if (!mapTypeAllowed(ref.type)) {
      return {
        ref, obj: undefined, chip: deriveChip(ref.type, undefined, 'missing')
      };
    }
    const obj = findLive(ref, list);

    return {
      ref, obj, chip: deriveChip(ref.type, obj, state(ref.type))
    };
  }), list, state);

  return {
    row, objects, tone: rowTone(objects.map((o) => o.chip), row.noClusterControl)
  };
}

export function resolveAll(doc: ControlsDoc, list: ListFn, state: StateFn): ResolvedRow[] {
  return doc.rows.map((r) => resolveRow(r, list, state));
}

/** Rows that name this object, for the column popover. */
export function rowsFor(doc: ControlsDoc, type: string, obj: KObj): ControlRow[] {
  return doc.rows.filter((r) => r.objects.some((ref) => ref.type === type && sameObject(ref, obj)));
}

/**
 * Every type controls.json names, so the Ledger can prefetch them, filtered to
 * the generator's allowlist (D-79): a map that names Secret, or any type the
 * generator would not write, never turns into a list call.
 */
export function typesIn(doc: ControlsDoc): string[] {
  return [...new Set(doc.rows.flatMap((r) => r.objects.map((o) => o.type)))].filter(mapTypeAllowed);
}

export function toneCounts(rows: { tone: Tone }[]): Record<Tone, number> {
  const out: Record<Tone, number> = {
    ok: 0, info: 0, warn: 0, error: 0, none: 0
  };

  rows.forEach((r) => {
    out[r.tone]++;
  });

  return out;
}

export function fileUrl(repoUrl: string, commit: string, path: string): string {
  return `${ repoUrl }/blob/${ commit }/${ path.replace(/\/$/, '') }`;
}

export function dirUrl(repoUrl: string, commit: string, path: string): string {
  return `${ repoUrl }/tree/${ commit }/${ path.replace(/\/$/, '') }`;
}
