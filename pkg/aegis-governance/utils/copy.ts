/**
 * Every user-facing string the extension renders, in one place, so a humanizer
 * pass and the banned-words test see all of it. The shell's own labels (product
 * name, side menu entry) live in l10n/en-us.yaml.
 *
 * House rules: short plain sentences, absolute dates, no em dash, and none
 * of the words __tests__/copy.test.ts bans in anything shown. Code names such
 * as LEDGER_PAGE and utils/ledger.ts are not shown and may stay.
 *
 * The five status words (0.5.0): In force, Set in Git, Settling, Failing and
 * No data. "Open gap" is a group, not a status.
 */

const plural = (n: number, one: string, many = `${ one }s`) => `${ n } ${ n === 1 ? one : many }`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Dec 12, 2026" from an ISO date or time; '' for anything else. Read in UTC, so a date never shifts by a day. */
export function absDate(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));

  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) {
    return '';
  }

  return `${ MONTHS[Number(m[2]) - 1] } ${ Number(m[3]) }, ${ m[1] }`;
}

/** "12s", "4m", "3h" for an age in milliseconds. */
export function age(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));

  if (s < 60) {
    return `${ s }s`;
  }
  if (s < 3600) {
    return `${ Math.floor(s / 60) }m`;
  }

  return `${ Math.floor(s / 3600) }h`;
}

export const COPY = {
  product: 'AI Governance',
  page:    {
    title:     'Controls',
    freshness: (ago: string, sha7: string, date: string) => `Read ${ ago } ago · map from Git ${ sha7 }${ date ? `, ${ date }` : '' }`,
    reading:   'Reading the cluster',
    notLocal:  'AI Governance reads the local cluster only. Open it from local.',
    sample:    'Sample data. Nothing here comes from your cluster.',
    useLive:   'Use live data',
    listLabel: 'Controls, worst first',
  },
  /** The five status words, and what each means (tooltip and legend). */
  status: {
    word: {
      failing: 'Failing', settling: 'Settling', nodata: 'No data', inforce: 'In force', set: 'Set in Git'
    } as Record<string, string>,
    meaning: {
      failing:  'Rancher reports a problem.',
      settling: 'Applied, still catching up.',
      nodata:   'Could not be read.',
      inforce:  'Rancher reports it active.',
      set:      'Defined in Git; the object has no status to read.',
    } as Record<string, string>,
  },
  /** Group headers and filter toggles. */
  group: {
    failing: 'Failing', settling: 'Settling', nodata: 'No data', gap: 'Open gap', inforce: 'In force', set: 'Set in Git'
  } as Record<string, string>,
  filter: {
    label:   'Show',
    all:     'All',
    toggle:  {
      failing: 'Failing', settling: 'Settling', nodata: 'No data', gap: 'Open gaps', inforce: 'In force', set: 'Set in Git'
    } as Record<string, string>,
    input:   'Filter controls',
    count:   (n: number, m: number) => `${ n } of ${ m }`,
    none:    'No control matches.',
    clear:   'Clear filters',
  },
  pressing: {
    failing:     (name: string) => `${ name } is failing.`,
    settling:    (name: string) => `${ name } is settling.`,
    nodata:      (name: string) => `${ name } could not be read.`,
    gap:         (name: string) => `${ name } has an open gap.`,
    clear:       (n: number, m: number) => `Nothing needs you. ${ n } of ${ m } controls are in force or set in Git.`,
    settlingWhy: (n: number, m: number) => `${ n } of ${ plural(m, 'object') } ${ n === 1 ? 'is' : 'are' } still applying.`,
  },
  sentence: {
    failing:   (kind: string, name: string, what: string) => `${ kind } ${ name } reports ${ what }.`,
    settling:  (n: number, m: number) => `${ n } of ${ plural(m, 'object') } still applying.`,
    noData:    (n: number, m: number) => `${ n } of ${ plural(m, 'object') } could not be read.`,
    noObjects: 'No object here to read.',
    byNature:  'Nothing in the cluster can check this.',
    set:       (n: number, m: number) => `${ n } of ${ plural(m, 'object') } set in Git, with no status to read.`,
    inForce:   (n: number, m: number, set: number) => `${ n } of ${ plural(m, 'object') } in force.${ set ? ` ${ set } set in Git.` : '' }`,
    gap:       (clause: string) => `One open gap: ${ clause }${ String(clause).endsWith('...') ? '' : '.' }`,
  },
  row: {
    figure:           (n: number, m: number) => `${ n } of ${ m } in force`,
    figureSet:        (n: number, m: number) => `${ n } of ${ m } set in Git`,
    was:              (id: string) => `was ${ id }`,
    noClusterControl: 'none in the cluster, by nature',
    noObjects:        'no object this page reads',
  },
  button: {
    open:        'Open',
    howToFix:    'How to fix',
    needsTriage: 'Needs triage',
    askLiz:      'Ask Liz',
    copyFix:     'Copy to fix',
    copyGates:   'Copy gate command',
    copyTriage:  'Copy for triage',
    copyCommand: 'Copy command',
    close:       'Close',
    back:        'Back',
    prev:        'Previous control',
    next:        'Next control',
  },
  drift: {
    quietUnder: 'No change since you opened this page.',
    quiet:      (min: number) => `No change in ${ plural(min, 'minute') }.`,
    edited:     (obj: string) => `${ obj } was edited outside Git.`,
    putBack:    (obj: string, s: number) => `${ obj } was edited outside Git. Fleet put it back ${ s }s later.`,
    restored:   (obj: string) => `${ obj } is back to its Git copy.`,
    added:      (obj: string) => `${ obj } was added.`,
    removed:    (obj: string) => `${ obj } was removed.`,
    commit:     (name: string, sha7: string) => `GitRepo ${ name } moved to ${ sha7 }.`,
    modified:   (detail: string) => `${ detail }.`,
    showAll:    (n: number) => `Show all (${ n })`,
    hide:       'Hide',
    listLabel:  'Changes seen since you opened this page',
    simulate:   'Edit a sample policy and let it revert',
    simulating: 'Revert pending',
  },
  peek: {
    pos:          (i: number, n: number) => `${ i } of ${ n }`,
    protects:     'What it protects',
    cluster:      'In the cluster',
    gates:        'Proved by gates',
    gatesFrom:    'from docs/gates.md',
    fix:          'How to fix',
    budgets:      'Budgets and tenants',
    audit:        'Audit',
    spec:         'Live spec',
    sources:      'Sources',
    risk:         'Risk',
    means:        'What it means',
    nist:         'NIST',
    related:      'Also maps to',
    noObjects:    'No object in the cluster for this control.',
    noGates:      'No gate covers this control yet.',
    mapFile:      (path: string, sha7: string, date: string) => `${ path } at ${ sha7 }${ date ? `, ${ date }` : '' }`,
    readAt:       (time: string) => `read ${ time }`,
    noSpec:       'No live spec: the object was not read.',
    pick:         'Object',
    detail:       'Details',
    acceptedNote: 'Accepted and Attached mean the agentgateway controller took the policy and bound it. They do not show what the proxy did with any request.',
    declared:     'Declared budgets',
    declaredNote: 'Parsed from the live spec. Requests are per minute, tokens per hour.',
    budgetLeft:   'Budget left is not shown. It lives in proxy memory, not in Kubernetes.',
    tenant:       'tenant',
    requests:     'req/min',
    burst:        'burst',
    tokens:       'tokens/h',
    fallback:     '(no key match)',
    quota:        'Tenant quota, used of hard',
    unboundNote:  (vcp: string) => `${ vcp }: no namespace carries its policy label, so no quota is bound to it.`,
    notLoaded:    'Namespaces, quotas or k3k Clusters could not be read, so tenant detail is missing.',
    auditNote:    'Audit counts describe resources already running. They never change a status.',
    auditLine:    (fail: number, pass: number) => `${ fail } fail, ${ pass } pass`,
    auditNone:    'No audit result names this policy yet.',
    commit:       'synced commit',
    unresolved:   'not in the repo at the pinned commit',
  },
  layers: {
    agentgateway: 'agentgateway',
    kubewarden:   'Kubewarden',
    neuvector:    'NeuVector',
    k3k:          'k3k tenancy',
    fleet:        'Fleet',
    cis:          'CIS scan',
    other:        'Other',
  } as Record<string, string>,
  gate: {
    passed:       (date: string) => `Passed ${ date }`,
    failed:       (date: string) => `Failed ${ date }`,
    passedNoDate: 'Passed',
    failedNoDate: 'Failed',
    open:         'Not run yet',
    unknown:      'Not recorded',
    passWhen:     'Pass when',
  },
  health: {
    reading: (n: number) => `Reading ${ plural(n, 'source') }`,
    all:     (n: number) => `All ${ plural(n, 'source') } read`,
    notRead: (n: number, list: string) => `${ plural(n, 'source') } not read: ${ list }`,
    source:  {
      map: 'control map', objects: 'cluster objects', fleet: 'Fleet', audit: 'openreports'
    } as Record<string, string>,
    why: {
      error: 'could not list', missing: 'not in this cluster', invalid: 'does not parse'
    } as Record<string, string>,
  },
  card: {
    title:      'AI governance',
    center:     (n: number, m: number) => `${ n } of ${ m }`,
    centerWord: 'in force',
    ring:       (n: number, m: number) => `${ n } of ${ m } controls in force`,
    open:       'Open AI Governance',
  },
  column:  { label: 'In force' },
  popover: {
    rows:    'Controls',
    noRows:  'No control names this object.',
    openRow: 'Open in AI Governance',
    facts:   'Read from the cluster',
  },
  map: {
    status: (state?: string) => {
      switch (state) {
      case 'loading':
      case undefined:
        return 'Reading the control map from the cluster.';
      case 'missing':
        return 'The control map is not in the cluster. Fleet adds it from the lab repo.';
      case 'invalid':
        return 'The control map could not be read. Its controls.json does not parse as a map this version reads.';
      default:
        return 'The control map could not be read. Your role needs get on ConfigMaps in cattle-ui-plugin-system.';
      }
    },
  },
  /** Tone names, kept for the hidden Changes page and the list-page chip. */
  posture: {
    toneName: {
      ok: 'In force', info: 'Set in Git', warn: 'Settling', error: 'Failing', none: 'No data'
    } as Record<string, string>,
  },
  /** Details of a session event, shown in the drift popover. */
  strip: {
    title:       'Session',
    edited:      'EDITED',
    specDiffers: 'spec differs from the copy first read',
    specAgain:   'spec changed again',
    specLoad:    'spec matches the copy first read again',
    race:        'spec changed twice between two watch events and now matches the copy first read',
    raceEdited:  'spec changed between two watch events and still differs from the copy first read',
    appeared:    'appeared after the page loaded',
    vanished:    'no longer in the cluster',
    commitMoved: (from: string, to: string) => `synced commit moved from ${ from } to ${ to }`,
    modifiedOn:  (n: number) => `Fleet records ${ plural(n, 'modified resource') }`,
    modifiedOff: 'Fleet no longer records a modified resource',
  },
  fix: {
    steps:        'Steps',
    done:         'Done when',
    files:        'Files',
    noFiles:      'No file paths for this control.',
    escalate:     'This fix needs sign-off first. It is on the escalation list in CLAUDE.md.',
    checklist:    'This fix is a setting outside Git, so there is no pull request to write.',
    prSteps:      [
      'Branch from main.',
      'Make the change in the files below.',
      'Run scripts/validate.sh until it reports 0 FAIL.',
      'Open a pull request. CI runs the same script.',
      'After the merge, run the gates below.',
    ],
    copied:       'Copied',
    copyFailed:   'The browser refused the clipboard. Select the text below and copy it by hand.',
    lizOpened:    'Liz is open with this control as context. Send the question when you are ready. She can explain and suggest a diff, but she applies nothing.',
    lizCopied:    'Liz is not installed here, so the question was copied.',
    readOnly:     'These buttons copy text or open Liz. None of them changes the cluster or the repo.',
    defaultDone:  'The gap is closed in Git, scripts/validate.sh reports 0 FAIL, and the gates pass after the merge.',
    noGate:       'No gate in docs/gates.md covers this yet. Add one in the same pull request.',
    detected:     '(read from the gap text)',
    escalation:   {
      'sub-processor':     'a new third-party service or sub-processor',
      psa:                 'a PodSecurity deviation or a new PSA exemption',
      'neuvector-protect': 'promoting a NeuVector rule or process profile to Protect',
      'support-line':      'leaving the Rancher 2.15, RKE2 v1.36 and k3k 1.2 support line',
      'data-tier':         'up-tiering the data classification',
      exposure:            'exposing the box beyond the LAN',
    } as Record<string, string>,
  },
  chip: {
    typeMissing:    'type not found',
    objectMissing:  'not found',
    noStatus:       'no status yet',
    declared:       'declared',
    reachable:      'reachable',
    notReachable:   'not reachable',
    notActive:      'not active',
    pending:        (spec: string, applied: string) => `${ spec } set, ${ applied } applied`,
    accepted:       'Accepted',
    attached:       'Attached',
    notAccepted:    'not Accepted',
    notAttached:    'not Attached',
    statusBehind:   'status behind spec',
    ready:          'Ready',
    fail:           (n: number) => `${ n } fail`,
    scanSummary:    (fail: number, warn: number) => `${ fail } fail, ${ warn } warn`,
    phase:          (p: string) => p,
  },
  fact: {
    mode:          'mode',
    appliedMode:   'applied mode',
    policyStatus:  'policy status',
    generation:    'generation',
    ancestor:      'ancestor',
    policymode:    'NeuVector policy mode',
    phase:         'phase',
    version:       'version',
    commit:        'synced commit',
    bundle:        'bundle',
    lastRun:       'last run',
    total:         'controls checked',
    observedGen:   'observed generation',
    from:          'from',
    status:        'status',
  },
  commitFrom: {
    bundle:  (bundle: string, sha: string) => `bundle ${ bundle } @${ sha }`,
    gitrepo: (repo: string, sha: string) => `GitRepo ${ repo } @${ sha } (its bundle has no commit label)`,
    none:    'no synced commit found',
  },
  tenant: {
    quota:           'quota',
    cpu:             (used: string, hard: string) => `quota ${ used }/${ hard } CPU`,
    noQuota:         'no quota in this namespace',
    notRead:         'not read yet',
    unbound:         'no namespace bound',
    unboundNote:     (vcp: string) => `${ vcp }: no namespace carries its policy label, so no quota is bound to it.`,
    notLoaded:       'Namespaces, quotas, LimitRanges or k3k Clusters could not be read, so tenant detail is missing.',
    mismatch:        (applied: string) => `label and k3k disagree (k3k applied ${ applied })`,
    maxPerContainer: 'max per container',
    applied:         'k3k applied policy',
    title:           'Tenant namespaces',
    note:            'Read from the ResourceQuota and LimitRange k3k made in each namespace bound to the policy. Used against hard, live.',
    namespace:       'namespace',
    resource:        'resource',
    used:            'used',
    hard:            'hard',
    binding:         'bound by label policy.k3k.io/policy-name',
  },
  audit: {
    fact:     'audit (openreports)',
    counts:   (fail: number, pass: number) => `${ fail } fail, ${ pass } pass`,
    failIn:   'fail in',
    title:    'Audit findings',
    note:     'From the Kubewarden audit scanner (openreports Reports, rescanned every 15 minutes). They describe resources already running, not what admission did. The scanner ignores matchConditions, so k3k-* namespaces show FAILs for k3k system pods that admission lets through.',
    header:   (fail: number, pass: number, reports: number) => `Audit: ${ fail } fail, ${ pass } pass in ${ reports } reports`,
    none:     'No audit result names this policy yet.',
    policy:   'policy',
  },
  factory: {
    title:         'Software Factory',
    legend:        'In force: read and True. Set in Git: nothing to read. Settling: read but not settled. Failing: a condition reads False. No data: missing.',
    mapFrom:       (path: string, sha: string) => `Changes from ${ path } @${ sha }`,
    notLocal:      'The change map describes the local cluster. Open the Software Factory from the local cluster to read its objects.',
    fixtureBanner: 'Sample data: every change, object, commit and link on this page is made up.',
    intro:         'One card per change record in Git, in the lane of the station it has reached. The status field comes from Git; every coloured reading comes from a live object. Nothing on this page writes.',
    count:         (n: number) => (n === 1 ? '1 change' : `${ n } changes`),
    empty:         'No change records yet. A record is factory/changes/<id>/change.yaml in Git.',
    emptyLane:     'none',
    planned:       'planned',
    stations:      {
      intake:  'Intake',
      plan:    'Plan',
      build:   'Build',
      test:    'Test',
      secure:  'Secure',
      review:  'Review',
      release: 'Release',
      operate: 'Operate',
      govern:  'Govern',
    } as Record<string, string>,
    reads: {
      intake:  'GitHub issue named in the record',
      plan:    'change record in Git',
      build:   'status field, branch factory/<id>',
      test:    'preview GitRepo and its bundle (Fleet)',
      secure:  'admission and runtime objects of controls that cite the change\'s gates',
      review:  'status field (the PR is on GitHub)',
      release: 'downstream GitRepos (Fleet)',
      operate: 'the tenant\'s virtual cluster (k3k)',
      govern:  'controls that cite the change\'s gates',
    } as Record<string, string>,
    plannedBoxes: {
      build: { title: 'Build and sign image', note: 'cosign signature and a syft SBOM in CI, for in-house images only. Not built yet.' },
      test:  { title: 'In-cluster CI', note: 'Tests that run inside the preview. No runner is chosen yet.' },
    } as Record<string, { title: string; note: string }>,
    status: {
      requested: 'requested',
      planned:   'planned',
      building:  'building',
      review:    'in review',
      preview:   'preview',
      released:  'released',
      closed:    'closed',
      rejected:  'rejected',
    } as Record<string, string>,
    example:  'example',
    author:   { agent: 'agent', human: 'human' } as Record<string, string>,
    track:    (id: string) => `Stations of ${ id }`,
    open:     'Show stations',
    hide:     'Hide stations',
    links:    {
      spec:          'Spec',
      record:        'Record',
      branch:        'Branch',
      pulls:         'Pull request',
      issue:         (n: number) => `Issue #${ n }`,
      observability: 'SUSE Observability',
      ledger:        (id: string) => `Control ${ id }`,
    },
    fact: {
      record:    'record',
      spec:      'spec',
      branch:    'branch',
      namespace: 'preview namespace',
      expires:   'expires',
      tenant:    'virtual cluster',
    },
    read: {
      issue:           (n: number) => `issue #${ n }`,
      noIssue:         'no issue named',
      record:          (sha: string) => `record in Git @${ sha }`,
      rejected:        'rejected',
      building:        'building on its branch',
      handedOver:      'branch handed over',
      notYet:          'not reached',
      noPreview:       'no preview asked for',
      loading:         'not read yet',
      noPreviewRepo:   'GitRepo factory-previews not found',
      noBundle:        'no preview bundle yet',
      noBundleNow:     'no preview bundle',
      expired:         'preview past its expiry: teardown owed',
      previewReady:    'preview bundle Ready',
      previewNotReady: 'preview bundle not Ready',
      noGates:         'no gate named in the record',
      noLedger:        'control map not read',
      noAdmissionRow:  (gates: string) => `no admission or runtime object in a control citing ${ gates }`,
      admission:       (objects: number, rows: number) => `${ objects } object${ objects === 1 ? '' : 's' } in ${ rows } control${ rows === 1 ? '' : 's' }`,
      inReview:        'in review',
      merged:          'merged',
      noDownstream:    'no downstream GitRepo found',
      synced:          (ready: number, total: number) => `GitRepos Ready ${ ready }/${ total }`,
      noTenant:        (t: string) => `virtual cluster ${ t } not found`,
      tenantOnly:      (text: string) => `tenant ${ text }, nothing of this change runs yet`,
      tenant:          (text: string) => `tenant ${ text }`,
      noRow:           (gates: string) => `no control cites ${ gates }`,
      rows:            (ids: string) => `Controls ${ ids }`,
    },
    map: {
      status: (state?: string) => {
        switch (state) {
        case 'loading':
        case undefined:
          return 'Reading the change map from the cluster.';
        case 'missing':
          return 'No change map in this cluster: ConfigMap cattle-ui-plugin-system/aegis-factory-changes is not there. Nothing is shown rather than guessed.';
        case 'invalid':
          return 'The change map ConfigMap is there but its changes.json does not parse as a map this version reads. Nothing is shown rather than guessed.';
        default:
          return 'The change map ConfigMap could not be read (check that you may read ConfigMaps in cattle-ui-plugin-system). Nothing is shown rather than guessed.';
        }
      },
      ledgerNote: 'The Secure and Govern stations read the control map too. Without it they stay grey.',
    },
  },
};

