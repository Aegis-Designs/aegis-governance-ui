/**
 * Steve type ids and shared shapes. Plurals and versions were checked live on
 * 2026-12-12; see docs/object-shapes.md. Ids marked "derived" follow Steve's
 * `<group>.<kind>` rule and were not read from /v1/schemas.
 */

export const PRODUCT = 'aegis-governance';
export const STORE = 'aegis';
/** The page (0.5.0). `ledger` stays a route alias so old links and bookmarks land here. */
export const CONTROLS_PAGE = 'controls';
export const LEDGER_PAGE = 'ledger';
export const FACTORY_PAGE = 'factory';
/** The only cluster the extension registers its product on (D-79). */
export const LOCAL_CLUSTER = 'local';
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

/**
 * The only types a control map may make the extension list (D-79). The same
 * thirteen kinds as the generator's TRACKED_KINDS (scripts/controls-lib.js), so
 * a hand-edited map that names Secret, or any other type, gets a grey chip and
 * no list call. A test keeps the two lists equal.
 */
export const MAP_TYPES: string[] = [
  TYPES.CAP, TYPES.CAPG, TYPES.AGPOL,
  TYPES.NV_CLUSTER, TYPES.NV_RULE, TYPES.NV_DLP, TYPES.NV_WAF, TYPES.NV_GROUP,
  TYPES.K3K_CLUSTER, TYPES.K3K_VCP, TYPES.AIWORKLOAD, TYPES.CLUSTER_SCAN, TYPES.GIT_REPO,
];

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
 * The change map for the Factory page (0.4.0): ConfigMap aegis-factory-changes,
 * made by scripts/gen-factory.js from factory/changes/<id>/change.yaml in Git.
 */
export const FACTORY_CONFIGMAP = {
  namespace: 'cattle-ui-plugin-system',
  name:      'aegis-factory-changes',
  key:       'changes.json',
};

/** Names the Factory page reads live. They are conventions of the change map's repo, not read from the map. */
export const FACTORY = {
  /** Workspace of the preview GitRepo and of downstream GitRepos. */
  workspace:           'fleet-default',
  /** GitRepo that would deploy factory/previews/<id>/ (planned in the lab). */
  previewRepo:         'factory-previews',
  /** Bundle name a preview's fleet.yaml sets with `name:` (factory-preview-<id>). */
  previewBundlePrefix: 'factory-preview-',
} as const;

export type ChangeStatus = 'requested' | 'planned' | 'building' | 'review' | 'preview' | 'released' | 'closed' | 'rejected';

export interface FactoryChange {
  id: string;
  title: string;
  status: ChangeStatus;
  author: 'agent' | 'human';
  tenant: string;
  dataClass: string;
  /** GitHub issue number, 0 when there is none. */
  issue: number;
  branch: string;
  created: string;
  example: boolean;
  gates: string[];
  preview: { namespace: string; expiresAt: string } | null;
  /** Paths of the record's files at the map's commit. */
  files: { record: string; spec: string | null };
}

export interface FactoryDoc {
  generatedBy: string;
  source: { repo: string; path: string; commit: string; committedAt: string };
  links: { observability: string | null };
  changes: FactoryChange[];
}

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
  /** Kept in the map for the run of show; the UI never renders it (0.5.0). */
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

/** Keys of the escalation list in the lab CLAUDE.md. */
export type Escalation = 'sub-processor' | 'psa' | 'neuvector-protect' | 'support-line' | 'data-tier' | 'exposure';

export interface Remedy {
  item: string;
  fix: FixKind;
  proof: string[];
  doneWhen: string;
  escalation: Escalation | null;
}

export type GateStatus = 'pass' | 'fail' | 'open' | 'unknown';

export interface GateInfo {
  title: string;
  command: string;
  passWhen: string;
  /** From the Status column of docs/gates.md (generator 0.5.0 on); absent in older maps. */
  status?: GateStatus;
  /** ISO date (YYYY-MM-DD) of that status, or null. */
  date?: string | null;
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
  /** GitRepo commit events only: the short commit it moved to. */
  commit?: string;
  detail: string;
}
