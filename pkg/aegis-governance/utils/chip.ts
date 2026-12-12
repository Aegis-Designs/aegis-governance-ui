/**
 * Turn one live object into a chip. Pure: no store, no Vue.
 *
 * Grey rule: a chip is grey ("none") whenever the type is missing, the object is
 * missing, or the status it needs has not been written. It is green ("ok") only
 * when every fact it depends on was read from status and reads True.
 */
import {
  Chip, Fact, KObj, Tone, TypeState, TYPES
} from '../types';
import { COPY } from './copy';

interface Condition {
  type: string;
  status?: string;
  reason?: string;
  message?: string;
  observedGeneration?: number;
}

export function findCondition(conditions: Condition[] | undefined, type: string): Condition | undefined {
  return (conditions || []).find((c) => c?.type === type);
}

/** "True" gives true, "False" gives false, anything else (absent, "Unknown") gives undefined. */
export function condValue(c: Condition | undefined): boolean | undefined {
  if (!c) {
    return undefined;
  }
  if (c.status === 'True') {
    return true;
  }
  if (c.status === 'False') {
    return false;
  }

  return undefined;
}

const RANK: Record<Tone, number> = {
  none: 4, error: 3, warn: 2, info: 1, ok: 0
};

export function worst(tones: Tone[]): Tone {
  return tones.reduce<Tone>((w, t) => (RANK[t] > RANK[w] ? t : w), 'ok');
}

function gen(obj: KObj): Fact[] {
  return obj.metadata?.generation !== undefined ? [{ label: COPY.fact.generation, value: String(obj.metadata.generation) }] : [];
}

function missingChip(kind: 'type' | 'object'): Chip {
  return {
    tone:    'none',
    text:    kind === 'type' ? COPY.chip.typeMissing : COPY.chip.objectMissing,
    facts:   [],
    missing: kind,
  };
}

/** Kubewarden ClusterAdmissionPolicy and ClusterAdmissionPolicyGroup. */
export function kubewardenChip(obj: KObj): Chip {
  const specMode: string = obj.spec?.mode || 'protect'; // Kubewarden's default mode is protect
  const status = obj.status || {};
  const applied: string | undefined = status.mode;
  const active = condValue(findCondition(status.conditions, 'PolicyActive'));
  const reachable = condValue(findCondition(status.conditions, 'PolicyUniquelyReachable'));
  const facts: Fact[] = [
    { label: COPY.fact.mode, value: specMode },
    ...(applied ? [{ label: COPY.fact.appliedMode, value: applied }] : []),
    ...(status.policyStatus ? [{ label: COPY.fact.policyStatus, value: String(status.policyStatus) }] : []),
    {
      label: 'PolicyActive', value: active === undefined ? 'unknown' : String(active), tone: active === undefined ? 'none' : active ? 'ok' : 'error'
    },
    {
      label: 'PolicyUniquelyReachable', value: reachable === undefined ? 'unknown' : String(reachable), tone: reachable === undefined ? 'none' : reachable ? 'ok' : 'error'
    },
    ...gen(obj),
  ];

  if (active === false) {
    return {
      tone: 'error', text: `${ specMode } · ${ COPY.chip.notActive }`, facts
    };
  }
  if (reachable === false) {
    return {
      tone: 'error', text: `${ specMode } · ${ COPY.chip.notReachable }`, facts
    };
  }
  if (active === undefined || reachable === undefined) {
    return {
      tone: 'none', text: `${ specMode } · ${ COPY.chip.noStatus }`, facts, missing: 'status'
    };
  }
  if (applied && applied !== specMode) {
    return {
      tone: 'warn', text: COPY.chip.pending(specMode, applied), facts
    };
  }
  if (!applied) {
    return {
      tone: 'none', text: `${ specMode } · ${ COPY.chip.noStatus }`, facts, missing: 'status'
    };
  }

  return {
    tone: specMode === 'protect' ? 'ok' : 'info', text: `${ specMode } · ${ COPY.chip.reachable }`, facts
  };
}

/**
 * agentgateway AgentgatewayPolicy. Conditions sit under status.ancestors[]
 * (Gateway API PolicyAncestorStatus) (docs/object-shapes.md).
 */
export function agentgatewayChip(obj: KObj): Chip {
  const ancestors: any[] = obj.status?.ancestors || [];
  const generation = obj.metadata?.generation;
  const facts: Fact[] = [...gen(obj)];

  if (!ancestors.length) {
    return {
      tone: 'none', text: COPY.chip.noStatus, facts, missing: 'status'
    };
  }
  // Read every ancestor first, then decide, so the result never depends on ancestor order.
  // A False wins over unknown, unknown over stale, as in the Kubewarden chip.
  let anyNotAccepted = false;
  let anyNotAttached = false;
  let anyUnknown = false;
  let anyStale = false;

  for (const a of ancestors) {
    const ref = a.ancestorRef || {};
    const accepted = findCondition(a.conditions, 'Accepted');
    const attached = findCondition(a.conditions, 'Attached');
    const acc = condValue(accepted);
    const att = condValue(attached);
    const stale = [accepted, attached].some((c) => c && generation !== undefined && c.observedGeneration !== undefined && c.observedGeneration < generation);
    const name = `${ ref.kind || '?' } ${ ref.namespace ? `${ ref.namespace }/` : '' }${ ref.name || '?' }`;

    facts.push({ label: COPY.fact.ancestor, value: name });
    facts.push({
      label: 'Accepted', value: acc === undefined ? 'unknown' : String(acc), tone: acc === undefined ? 'none' : acc ? 'ok' : 'error'
    });
    facts.push({
      label: 'Attached', value: att === undefined ? 'unknown' : String(att), tone: att === undefined ? 'none' : att ? 'ok' : 'error'
    });
    if (accepted?.observedGeneration !== undefined) {
      facts.push({
        label: COPY.fact.observedGen, value: String(accepted.observedGeneration), tone: stale ? 'warn' : undefined
      });
    }
    anyNotAccepted = anyNotAccepted || acc === false;
    anyNotAttached = anyNotAttached || att === false;
    anyUnknown = anyUnknown || acc === undefined || att === undefined;
    anyStale = anyStale || stale;
  }

  if (anyNotAccepted) {
    return {
      tone: 'error', text: COPY.chip.notAccepted, facts
    };
  }
  if (anyNotAttached) {
    return {
      tone: 'error', text: COPY.chip.notAttached, facts
    };
  }
  if (anyUnknown) {
    return {
      tone: 'none', text: COPY.chip.noStatus, facts, missing: 'status'
    };
  }
  if (anyStale) {
    return {
      tone: 'warn', text: COPY.chip.statusBehind, facts
    };
  }

  return {
    tone: 'ok', text: `${ COPY.chip.accepted } · ${ COPY.chip.attached }`, facts
  };
}

/** NeuVector CRs and VirtualClusterPolicy have no status. Existence is all there is: "declared". */
export function declaredChip(obj: KObj): Chip {
  const mode = obj.spec?.target?.policymode;

  return {
    tone:  'info',
    text:  mode ? `${ COPY.chip.declared } · ${ mode }` : COPY.chip.declared,
    facts: [...(mode ? [{ label: COPY.fact.policymode, value: String(mode) }] : []), ...gen(obj)],
  };
}

export function k3kClusterChip(obj: KObj): Chip {
  const phase = obj.status?.phase;
  const facts: Fact[] = [
    ...(obj.spec?.mode ? [{ label: COPY.fact.mode, value: String(obj.spec.mode) }] : []),
    ...(phase ? [{ label: COPY.fact.phase, value: String(phase) }] : []),
    ...gen(obj),
  ];

  if (!phase) {
    return {
      tone: 'none', text: COPY.chip.noStatus, facts, missing: 'status'
    };
  }

  return {
    tone: phase === 'Ready' ? 'ok' : 'warn', text: phase === 'Ready' ? COPY.chip.ready : COPY.chip.phase(phase), facts
  };
}

export function aiWorkloadChip(obj: KObj): Chip {
  const phase = obj.status?.phase;
  const version = obj.status?.deployedSource?.version;
  const facts: Fact[] = [
    ...(phase ? [{ label: COPY.fact.phase, value: String(phase) }] : []),
    ...(version ? [{ label: COPY.fact.version, value: String(version) }] : []),
    ...gen(obj),
  ];

  if (!phase) {
    return {
      tone: 'none', text: COPY.chip.noStatus, facts, missing: 'status'
    };
  }

  return {
    tone: phase === 'Running' ? 'ok' : 'warn', text: version ? `${ phase } ${ version }` : phase, facts
  };
}

/** CIS ClusterScan. Never green: warn counts are manual checks, so 0 fail reads blue. */
export function clusterScanChip(obj: KObj): Chip {
  const s = obj.status?.summary;

  if (!s) {
    return {
      tone: 'none', text: COPY.chip.noStatus, facts: [], missing: 'status'
    };
  }
  const fail = Number(s.fail || 0);
  const warn = Number(s.warn || 0);
  const facts: Fact[] = [
    { label: COPY.fact.total, value: String(s.total ?? '') },
    { label: 'pass', value: String(s.pass ?? 0) },
    {
      label: 'fail', value: String(fail), tone: fail ? 'error' : undefined
    },
    { label: 'warn', value: String(warn) },
    { label: 'not applicable', value: String(s.notApplicable ?? 0) },
    ...(obj.status?.lastRunTimestamp ? [{ label: COPY.fact.lastRun, value: String(obj.status.lastRunTimestamp) }] : []),
  ];

  return {
    tone: fail ? 'error' : 'info', text: fail ? COPY.chip.fail(fail) : COPY.chip.scanSummary(fail, warn), facts
  };
}

export function gitRepoChip(obj: KObj): Chip {
  const commit: string | undefined = obj.status?.commit;
  const ready = condValue(findCondition(obj.status?.conditions, 'Ready'));
  const facts: Fact[] = [
    ...(commit ? [{ label: COPY.fact.commit, value: commit }] : []),
    {
      label: 'Ready', value: ready === undefined ? 'unknown' : String(ready), tone: ready === undefined ? 'none' : ready ? 'ok' : 'warn'
    },
  ];

  if (!commit || ready === undefined) {
    return {
      tone: 'none', text: COPY.chip.noStatus, facts, missing: 'status'
    };
  }

  return {
    tone: ready ? 'ok' : 'warn', text: `${ ready ? COPY.chip.ready : 'not Ready' } @${ commit.slice(0, 7) }`, facts
  };
}

/**
 * Chip for any tracked type. `typeState` is how the store saw the type: a type
 * that is missing from the schema list is grey no matter what `obj` holds.
 */
export function deriveChip(type: string, obj: KObj | undefined, typeState?: TypeState): Chip {
  if (typeState === 'missing' || typeState === 'error') {
    return missingChip('type');
  }
  if (!obj) {
    return missingChip('object');
  }
  switch (type) {
  case TYPES.CAP:
  case TYPES.CAPG:
    return kubewardenChip(obj);
  case TYPES.AGPOL:
    return agentgatewayChip(obj);
  case TYPES.NV_CLUSTER:
  case TYPES.NV_RULE:
  case TYPES.NV_DLP:
  case TYPES.NV_WAF:
  case TYPES.NV_GROUP:
  case TYPES.K3K_VCP:
    return declaredChip(obj);
  case TYPES.K3K_CLUSTER:
    return k3kClusterChip(obj);
  case TYPES.AIWORKLOAD:
    return aiWorkloadChip(obj);
  case TYPES.CLUSTER_SCAN:
    return clusterScanChip(obj);
  case TYPES.GIT_REPO:
    return gitRepoChip(obj);
  default:
    return {
      tone: 'none', text: COPY.chip.noStatus, facts: [], missing: 'status'
    };
  }
}

/**
 * Tone for a ledger row. Grey if the row has no object (or controls nothing in
 * the cluster) or if any object it names is missing. Otherwise the worst of
 * error and warn; a mix of green and blue reads green; all blue reads blue.
 */
export function rowTone(chips: Chip[], noClusterControl = false): Tone {
  if (noClusterControl || !chips.length) {
    return 'none';
  }
  const tones = chips.map((c) => c.tone);

  if (tones.includes('none')) {
    return 'none';
  }
  if (tones.includes('error')) {
    return 'error';
  }
  if (tones.includes('warn')) {
    return 'warn';
  }

  return tones.includes('ok') ? 'ok' : 'info';
}
