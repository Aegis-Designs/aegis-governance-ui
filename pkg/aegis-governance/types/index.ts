/**
 * Steve type ids and shared shapes. Plurals and versions were checked live on
 * 2026-12-12; see docs/object-shapes.md. Ids marked "derived" follow Steve's
 * `<group>.<kind>` rule and were not read from /v1/schemas.
 */

export const PRODUCT = 'aegis-governance';
export const STORE = 'aegis';
export const LEDGER_PAGE = 'ledger';
export const FORMATTER = 'AegisInForce';

export const TYPES = {
  CAP:            'policies.kubewarden.io.clusteradmissionpolicy',
  CAPG:           'policies.kubewarden.io.clusteradmissionpolicygroup', // derived
  AGPOL:          'agentgateway.dev.agentgatewaypolicy', // derived
  NV_CLUSTER:     'neuvector.com.nvclustersecurityrule', // derived
  NV_RULE:        'neuvector.com.nvsecurityrule', // derived
  NV_DLP:         'neuvector.com.nvdlpsecurityrule', // derived
  NV_WAF:         'neuvector.com.nvwafsecurityrule', // derived
  NV_GROUP:       'neuvector.com.nvgroupdefinition', // derived
  K3K_CLUSTER:    'k3k.io.cluster', // derived
  K3K_VCP:        'k3k.io.virtualclusterpolicy', // derived
  AIWORKLOAD:     'ai-factory.suse.com.aiworkload', // derived
  CLUSTER_SCAN:   'compliance.cattle.io.clusterscan',
  GIT_REPO:       'fleet.cattle.io.gitrepo',
  BUNDLE:         'fleet.cattle.io.bundle',
  BUNDLE_DEPLOY:  'fleet.cattle.io.bundledeployment',
  // Tenant detail and audit counts
  NAMESPACE:      'namespace',
  RESOURCE_QUOTA: 'resourcequota',
  LIMIT_RANGE:    'limitrange',
  REPORT:         'openreports.io.report',
  CONFIGMAP:      'configmap',
} as const;

/** Types the Ledger and the card read on top of the ones controls.json names. */
export const EXTRA_TYPES: string[] = [TYPES.NAMESPACE, TYPES.RESOURCE_QUOTA, TYPES.LIMIT_RANGE, TYPES.REPORT, TYPES.K3K_CLUSTER];

export type TypeId = typeof TYPES[keyof typeof TYPES];

/** Types that get the "In force" column on their list page. */
export const COLUMN_TYPES: string[] = [TYPES.CAP, TYPES.CAPG, TYPES.AGPOL];

/** Types whose spec the session timeline hashes (edits and restores). */
export const DRIFT_TYPES: string[] = [
  TYPES.CAP, TYPES.CAPG, TYPES.AGPOL,
  TYPES.NV_CLUSTER, TYPES.NV_RULE, TYPES.NV_DLP, TYPES.NV_WAF, TYPES.NV_GROUP,
  TYPES.K3K_VCP,
];

export const FLEET_LOCAL = 'fleet-local';

/**
 * The control map is not in the bundle. The cluster carries it as a ConfigMap,
 * made by scripts/gen-controls.js, and the extension reads it through Steve.
 */
export const CONTROLS_CONFIGMAP = {
  namespace: 'cattle-ui-plugin-system',
  name:      'aegis-governance-controls',
  key:       'controls.json',
};

export type ControlsState = 'loading' | 'ready' | 'missing' | 'invalid' | 'error';

/**
 * Tone of a chip or a ledger dot.
 * - ok:    every fact it needs was read from status and is True
 * - info:  declared only (exists, no status to read), or a neutral reading
 * - warn:  read, but not settled (monitor pending, status behind spec, phase not Ready)
 * - error: a condition reads False
 * - none:  grey. The type or the object is missing, or it has no status yet
 */
export type Tone = 'ok' | 'info' | 'warn' | 'error' | 'none';

export interface Fact {
  label: string;
  value: string;
  tone?: Tone;
}

export interface Chip {
  tone: Tone;
  text: string;
  facts: Fact[];
  missing?: 'type' | 'object' | 'status';
}

/** Minimal shape of a Kubernetes object as the Steve store hands it over. */
export interface KObj {
  id?: string;
  type?: string;
  apiVersion?: string;
  kind?: string;
  metadata: {
    name: string;
    namespace?: string;
    uid?: string;
    generation?: number;
    resourceVersion?: string;
    labels?: Record<string, string>;
    annotations?: Record<string, string>;
  };
  spec?: any;
  status?: any;
}

export interface ControlObject {
  type: string;
  kind: string;
  name: string;
  namespace: string | null;
  file: string;
}

export interface ControlFile {
  token: string;
  path: string;
  kind: 'file' | 'glob' | 'dir';
  resolved: boolean;
  note?: string;
}

export interface ControlRow {
  id: string;
  line: number;
  risk: string;
  related: string;
  id2025: string;
  nist: string;
  noClusterControl: boolean;
  beat: string;
  evidence: string;
  gates: string[];
  gap: string;
  files: ControlFile[];
  objects: ControlObject[];
  skipped: { path: string; reason: string }[];
  /** From the matrix's optional "## Remediation" table (control map from 0.3.0 on). */
  remedy?: Remedy;
  /** Title, command and pass condition of each gate the row cites, read from docs/gates.md. */
  gateInfo?: Record<string, GateInfo>;
}

export type FixKind = 'pr' | 'checklist' | 'escalate';

/** Keys of the lab CLAUDE.md "Escalate to Chase" list. */
export type Escalation = 'sub-processor' | 'psa' | 'neuvector-protect' | 'support-line' | 'data-tier' | 'exposure';

export interface Remedy {
  item: string;
  fix: FixKind;
  proof: string[];
  doneWhen: string;
  escalation: Escalation | null;
}

export interface GateInfo {
  title: string;
  command: string;
  passWhen: string;
}

export interface ControlsDoc {
  generatedBy: string;
  source: { repo: string; path: string; commit: string; committedAt: string };
  rows: ControlRow[];
}

/** Load state of one type in the cluster store, as the extension saw it. */
export type TypeState = 'loading' | 'ready' | 'missing' | 'error';

export type TimelineKind = 'edited' | 'restored' | 'added' | 'removed' | 'commit' | 'modified';

export interface TimelineEvent {
  seq: number;
  at: number;
  kind: TimelineKind;
  type: string;
  name: string;
  namespace?: string;
  fromGen?: number;
  toGen?: number;
  /** Set when the change and its revert both landed between two watch events. */
  race?: boolean;
  detail: string;
}
