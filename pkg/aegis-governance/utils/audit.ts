/**
 * Kubewarden audit results from openreports. The audit scanner writes
 * one `openreports.io/v1alpha1` Report per scanned resource, every 15 minutes,
 * labelled `app.kubernetes.io/managed-by=kubewarden`. Each result names its
 * policy as `kw.cap.<name>` or `kw.capg.<name>` (verified live 2026-12-12).
 *
 * These are audit findings about existing resources. They say nothing about
 * what admission did with a request.
 */
import { KObj, TYPES } from '../types';

export const MANAGED_BY = 'app.kubernetes.io/managed-by';

export interface Counts {
  pass: number;
  fail: number;
  warn: number;
  error: number;
  skip: number;
}

export interface PolicyAudit extends Counts {
  /** Namespaces with at least one fail for this policy. */
  failNamespaces: string[];
}

const COUNT_KEYS: string[] = ['pass', 'fail', 'warn', 'error', 'skip'];

function zero(): Counts {
  return {
    pass: 0, fail: 0, warn: 0, error: 0, skip: 0
  };
}

export function kubewardenReports(reports: KObj[] | null): KObj[] {
  return (reports || []).filter((r) => r.metadata?.labels?.[MANAGED_BY] === 'kubewarden');
}

/** `kw.cap.ai-signed-images` gives the CAP type and the name. */
export function parsePolicy(policy: unknown): { type: string; name: string } | undefined {
  const m = typeof policy === 'string' ? policy.match(/^kw\.(cap|capg)\.(.+)$/) : null;

  if (!m) {
    return undefined;
  }

  return { type: m[1] === 'cap' ? TYPES.CAP : TYPES.CAPG, name: m[2] };
}

export function auditByPolicy(reports: KObj[] | null): Record<string, PolicyAudit> {
  const out: Record<string, PolicyAudit & { ns: Set<string> }> = {};

  for (const r of kubewardenReports(reports)) {
    const ns = r.metadata?.namespace || '';

    for (const res of (r as any).results || []) {
      const p = parsePolicy(res?.policy);

      if (!p) {
        continue;
      }
      const key = `${ p.type }/${ p.name }`;
      const a = out[key] = out[key] || {
        ...zero(), failNamespaces: [], ns: new Set<string>()
      };
      const result = String(res.result || '') as keyof Counts;

      if (COUNT_KEYS.includes(result)) {
        (a as any)[result]++;
      }
      if (result === 'fail') {
        a.ns.add(ns);
      }
    }
  }

  return Object.fromEntries(Object.entries(out).map(([k, { ns, ...rest }]) => [k, { ...rest, failNamespaces: [...ns].sort() }]));
}

export function auditFor(audit: Record<string, PolicyAudit>, type: string, name: string): PolicyAudit | undefined {
  return audit[`${ type }/${ name }`];
}

export interface AuditTotals extends Counts {
  reports: number;
  namespaces: number;
}

/** Totals from each report's own `summary`. */
export function auditTotals(reports: KObj[] | null): AuditTotals {
  const list = kubewardenReports(reports);
  const t: AuditTotals = {
    ...zero(), reports: list.length, namespaces: new Set(list.map((r) => r.metadata?.namespace)).size
  };

  for (const r of list) {
    const s = (r as any).summary || {};

    (Object.keys(zero()) as (keyof Counts)[]).forEach((k) => {
      t[k] += Number(s[k] || 0);
    });
  }

  return t;
}
