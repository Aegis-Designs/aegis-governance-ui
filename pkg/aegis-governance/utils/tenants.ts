/**
 * Tenant detail. For each VirtualClusterPolicy the
 * Ledger names, find the host namespaces bound to it by the label
 * `policy.k3k.io/policy-name`, the ResourceQuota and LimitRange the k3k policy
 * controller made there, and the k3k Cluster living in that namespace.
 *
 * Shapes verified live on 2026-12-12: quota `k3k-sample-tenant-a` in `tenant-a-ns`
 * carries the same label, `status.hard` and `status.used`; Cluster
 * `status.policyName` names the policy k3k applied.
 */
import { Chip, Fact, KObj } from '../types';
import { formatQuantity, parseQuantity } from './quantity';
import { COPY } from './copy';

export const POLICY_LABEL = 'policy.k3k.io/policy-name';
export const NEAR_FULL = 0.9;

/** Quota lines shown, in this order, when the quota has them. */
export const QUOTA_RESOURCES = [
  'requests.cpu', 'limits.cpu', 'requests.memory', 'limits.memory', 'pods',
  'persistentvolumeclaims', 'requests.storage', 'requests.nvidia.com/gpu',
];

export interface QuotaLine {
  resource: string;
  used?: number;
  hard?: number;
  usedText: string;
  hardText: string;
  ratio?: number;
  /** At 90% or more of hard, or anything used against a hard limit of 0. */
  over: boolean;
}

export interface TenantBinding {
  namespace: string;
  quota?: KObj;
  limitRange?: KObj;
  cluster?: KObj;
  lines: QuotaLine[];
  /** Cluster.status.policyName, when a k3k Cluster lives in the namespace. */
  appliedPolicy?: string;
  /** The namespace label and the cluster's applied policy disagree. */
  mismatch: boolean;
  maxPerContainer?: { cpu?: string; memory?: string };
}

export function quotaLines(quota: KObj | undefined): QuotaLine[] {
  const hard = quota?.status?.hard || {};
  const used = quota?.status?.used || {};

  return QUOTA_RESOURCES.filter((r) => r in hard).map((r) => {
    const h = parseQuantity(hard[r]);
    const u = used[r] === undefined ? undefined : parseQuantity(used[r]);

    return {
      resource: r,
      used:     u,
      hard:     h,
      usedText: formatQuantity(r, u),
      hardText: formatQuantity(r, h),
      ratio:    h && u !== undefined ? u / h : undefined,
      over:     u !== undefined && h !== undefined && (h > 0 ? u / h >= NEAR_FULL : u > 0),
    };
  });
}

function byNs(list: KObj[] | null, ns: string): KObj[] {
  return (list || []).filter((o) => o.metadata?.namespace === ns);
}

/** Prefer the object the policy controller labelled; otherwise the only one there. */
function pick(list: KObj[], vcp: string): KObj | undefined {
  return list.find((o) => o.metadata?.labels?.[POLICY_LABEL] === vcp) || (list.length === 1 ? list[0] : undefined);
}

export interface TenantLists {
  namespaces: KObj[] | null;
  quotas: KObj[] | null;
  limitRanges: KObj[] | null;
  clusters: KObj[] | null;
}

export function bindingsFor(vcp: string, l: TenantLists): TenantBinding[] {
  const nss = (l.namespaces || []).filter((n) => n.metadata?.labels?.[POLICY_LABEL] === vcp);

  return nss.map((n) => {
    const ns = n.metadata.name;
    const quota = pick(byNs(l.quotas, ns), vcp);
    const limitRange = pick(byNs(l.limitRanges, ns), vcp);
    const cluster = byNs(l.clusters, ns)[0];
    const applied: string | undefined = cluster?.status?.policyName;
    const container = (limitRange?.spec?.limits || []).find((x: any) => x?.type === 'Container');

    return {
      namespace:       ns,
      quota,
      limitRange,
      cluster,
      lines:           quotaLines(quota),
      appliedPolicy:   applied,
      mismatch:        !!applied && applied !== vcp,
      maxPerContainer: container?.max ? { cpu: container.max.cpu, memory: container.max.memory } : undefined,
    };
  });
}

/**
 * One chip per bound namespace. Blue is a plain reading (quota used against
 * hard). Amber: a line at 90% or more of its hard limit, or the label and the
 * k3k Cluster disagree. Grey: the quota is not there, or a list did not load.
 */
export type ListsState = 'ready' | 'loading' | 'missing';

export function bindingChip(b: TenantBinding, lists: ListsState | boolean): Chip {
  const st: ListsState = lists === true ? 'ready' : lists === false ? 'missing' : lists;

  if (st !== 'ready') {
    return {
      tone: 'none', text: st === 'loading' ? COPY.tenant.notRead : COPY.chip.typeMissing, facts: [], missing: 'type'
    };
  }
  const facts: Fact[] = b.lines.map((x) => ({
    label: x.resource,
    value: `${ x.usedText } / ${ x.hardText }`,
    tone:  x.over ? 'warn' : x.used === undefined ? 'none' : undefined,
  }));

  if (b.maxPerContainer) {
    facts.push({ label: COPY.tenant.maxPerContainer, value: `${ b.maxPerContainer.cpu || '-' } CPU, ${ b.maxPerContainer.memory || '-' }` });
  }
  if (b.appliedPolicy) {
    facts.push({
      label: COPY.tenant.applied, value: b.appliedPolicy, tone: b.mismatch ? 'warn' : undefined
    });
  }
  if (!b.quota) {
    return {
      tone: 'none', text: COPY.tenant.noQuota, facts, missing: 'object'
    };
  }
  if (!b.lines.length || b.lines.every((x) => x.used === undefined)) {
    return {
      tone: 'none', text: COPY.chip.noStatus, facts, missing: 'status'
    };
  }
  const cpu = b.lines.find((x) => x.resource === 'requests.cpu');
  const text = cpu ? COPY.tenant.cpu(cpu.usedText, cpu.hardText) : COPY.tenant.quota;
  const near = b.lines.some((x) => x.over);

  if (b.mismatch) {
    return {
      tone: 'warn', text: COPY.tenant.mismatch(b.appliedPolicy || ''), facts
    };
  }

  return {
    tone: near ? 'warn' : 'info', text, facts
  };
}
