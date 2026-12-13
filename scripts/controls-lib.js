/**
 * Pure helpers for scripts/gen-controls.js.
 *
 * They turn the lab's docs/control-matrix.md, read at one pinned commit, into the
 * rows of pkg/aegis-governance/data/controls.json. Nothing here touches the network
 * or the cluster, and nothing here supplies a mode or a status: those are read live
 * by the extension.
 */
const YAML = require('yaml');

/**
 * Kinds whose live objects the extension reads. Keyed by `<group>/<Kind>`, value is
 * the Steve type id (see docs/object-shapes.md).
 */
const TRACKED_KINDS = {
  'policies.kubewarden.io/ClusterAdmissionPolicy':      'policies.kubewarden.io.clusteradmissionpolicy',
  'policies.kubewarden.io/ClusterAdmissionPolicyGroup': 'policies.kubewarden.io.clusteradmissionpolicygroup',
  'agentgateway.dev/AgentgatewayPolicy':                'agentgateway.dev.agentgatewaypolicy',
  'neuvector.com/NvClusterSecurityRule':                'neuvector.com.nvclustersecurityrule',
  'neuvector.com/NvSecurityRule':                       'neuvector.com.nvsecurityrule',
  'neuvector.com/NvDlpSecurityRule':                    'neuvector.com.nvdlpsecurityrule',
  'neuvector.com/NvWafSecurityRule':                    'neuvector.com.nvwafsecurityrule',
  'neuvector.com/NvGroupDefinition':                    'neuvector.com.nvgroupdefinition',
  'k3k.io/Cluster':                                     'k3k.io.cluster',
  'k3k.io/VirtualClusterPolicy':                        'k3k.io.virtualclusterpolicy',
  'ai-factory.suse.com/AIWorkload':                     'ai-factory.suse.com.aiworkload',
  'compliance.cattle.io/ClusterScan':                   'compliance.cattle.io.clusterscan',
  'fleet.cattle.io/GitRepo':                            'fleet.cattle.io.gitrepo',
};

/** Strip the markdown the matrix uses inside cells: bold, code ticks, links. */
function plain(text) {
  return String(text || '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Split one markdown table line into cells. Pipes inside backticks are kept. */
function splitRow(line) {
  const cells = [];
  let cur = '';
  let inCode = false;

  const text = line.trim().replace(/^\|/, '').replace(/\|$/, '');

  for (let k = 0; k < text.length; k++) {
    const ch = text[k];

    // "\|" is a literal pipe in a markdown table cell (docs/gates.md writes shell pipes that way).
    if (ch === '\\' && text[k + 1] === '|') {
      cur += '|';
      k++;
      continue;
    }
    if (ch === '`') {
      inCode = !inCode;
    }
    if (ch === '|' && !inCode) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());

  return cells;
}

/** Expand shell-style braces: `a/{b,c}.yaml` gives `a/b.yaml` and `a/c.yaml`. */
function expandBraces(pattern) {
  const m = pattern.match(/^(.*?)\{([^{}]+)\}(.*)$/);

  if (!m) {
    return [pattern];
  }

  return m[2].split(',').flatMap((part) => expandBraces(`${ m[1] }${ part.trim() }${ m[3] }`));
}

/**
 * Backticked tokens in a cell that look like repo paths. Tokens such as
 * `Reject`, `profile: cis` or `x-guardrail: prompt-injection` are not paths.
 */
function pathTokens(cell) {
  const out = [];
  const re = /`([^`]+)`/g;
  let m;

  while ((m = re.exec(cell))) {
    const tok = m[1].trim();

    if (/\s/.test(tok) || tok.includes(':') || tok.includes('@')) {
      continue;
    }
    if (/\.(ya?ml|json|sh|md)$/.test(tok) || tok.endsWith('/') || tok.startsWith('.github/')) {
      out.push(tok);
    }
  }

  return [...new Set(out)];
}

function globToRegExp(glob) {
  const body = glob
    .split('*')
    .map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('[^/]*');

  return new RegExp(`^${ body }$`);
}

/**
 * Resolve path tokens against the list of files in the lab tree at the pinned
 * commit. Order: exact path, glob, directory prefix, then a unique basename match
 * (the matrix sometimes names a file without its folder).
 */
function resolvePaths(tokens, tree) {
  const files = new Set(tree);
  const out = [];

  for (const tok of tokens) {
    for (const pattern of expandBraces(tok)) {
      if (pattern.endsWith('/')) {
        const hits = tree.filter((f) => f.startsWith(pattern));

        out.push({
          token: tok, path: pattern, kind: 'dir', resolved: hits.length > 0, files: []
        });
        continue;
      }
      if (pattern.includes('*')) {
        const re = globToRegExp(pattern);
        const hits = tree.filter((f) => re.test(f));

        out.push({
          token: tok, path: pattern, kind: 'glob', resolved: hits.length > 0, files: hits
        });
        continue;
      }
      if (files.has(pattern)) {
        out.push({
          token: tok, path: pattern, kind: 'file', resolved: true, files: [pattern]
        });
        continue;
      }
      const base = pattern.split('/').pop();
      const hits = tree.filter((f) => f.split('/').pop() === base);

      if (hits.length === 1) {
        out.push({
          token: tok, path: hits[0], kind: 'file', resolved: true, files: hits
        });
      } else {
        out.push({
          token: tok, path: pattern, kind: 'file', resolved: false, files: [], note: hits.length > 1 ? `ambiguous basename (${ hits.length } matches)` : 'not in the tree at this commit'
        });
      }
    }
  }

  return out;
}

/** Objects of tracked kinds declared in one YAML file. Helm templates are skipped. */
function objectsFromYaml(text, path) {
  if (/{{[^}]*}}/.test(text)) {
    return { objects: [], skipped: 'templated' };
  }
  let docs;

  try {
    docs = YAML.parseAllDocuments(text).map((d) => d.toJSON());
  } catch (e) {
    return { objects: [], skipped: `parse error: ${ e.message }` };
  }
  const objects = [];

  for (const doc of docs) {
    if (!doc || typeof doc !== 'object' || !doc.apiVersion || !doc.kind || !doc.metadata?.name) {
      continue;
    }
    const group = String(doc.apiVersion).includes('/') ? String(doc.apiVersion).split('/')[0] : '';
    const type = TRACKED_KINDS[`${ group }/${ doc.kind }`];

    if (type) {
      objects.push({
        type,
        kind:      doc.kind,
        name:      doc.metadata.name,
        namespace: doc.metadata.namespace || null,
        file:      path,
      });
    }
  }

  return { objects };
}

/** The text after "**Gap:**" or "**Gaps:**" in a control cell, as plain text. */
function gapText(cell) {
  const m = cell.match(/\*\*Gaps?:\*\*([\s\S]*)$/);

  return m ? plain(m[1]) : '';
}

/** "A1, B2, C3" gives three gates; "n/a" gives none. */
function splitList(cell) {
  const p = plain(cell);

  if (!p || p === 'n/a') {
    return [];
  }

  return p.split(/,\s*/).map((s) => s.trim()).filter(Boolean);
}

/** Parse the "## The matrix" table. Returns one entry per C-row, cells kept raw. */
function parseMatrix(md) {
  const lines = md.split('\n');
  const start = lines.findIndex((l) => /^##\s+The matrix/.test(l));

  if (start < 0) {
    throw new Error('control-matrix.md: "## The matrix" heading not found');
  }
  let i = lines.findIndex((l, idx) => idx > start && l.trim().startsWith('|'));

  if (i < 0) {
    throw new Error('control-matrix.md: matrix table not found');
  }
  const header = splitRow(lines[i]).map((h) => plain(h).toLowerCase());
  const want = ['#', 'risk (2026)', '2025 id', 'nist ai 600-1 / ai rmf', 'control in this repo', 'demo beat', 'evidence', 'gate'];

  if (want.some((w, idx) => header[idx] !== w)) {
    throw new Error(`control-matrix.md: unexpected columns: ${ header.join(' | ') }`);
  }
  i += 2; // header and separator
  const rows = [];

  for (; i < lines.length && lines[i].trim().startsWith('|'); i++) {
    const cells = splitRow(lines[i]);

    if (cells.length !== want.length || !/^C\d{2}$/.test(cells[0])) {
      throw new Error(`control-matrix.md line ${ i + 1 }: cannot read row`);
    }
    rows.push({ line: i + 1, cells });
  }

  return rows;
}

/** Bold text of the risk cell, then the rest after the first semicolon. */
function splitRisk(cell) {
  const bold = cell.match(/\*\*(.+?)\*\*/);
  const title = plain(bold ? bold[1] : cell.split(';')[0]);
  const rest = plain(cell.replace(/\*\*(.+?)\*\*/, '')).replace(/^[;:\s]+/, '');

  return { title, related: rest };
}

/**
 * Build one controls.json row. `tree` lists files at the commit; `readFile` returns
 * the text of a file at the commit (or null).
 */
function buildRow({ line, cells }, tree, readFile) {
  const [id, riskCell, id2025, nist, control, beat, evidence, gates] = cells;
  const risk = splitRisk(riskCell);
  const files = resolvePaths(pathTokens(control), tree);
  const objects = [];
  const skipped = [];
  const seen = new Set();

  for (const f of files) {
    for (const path of f.files) {
      if (!/\.ya?ml$/.test(path)) {
        continue;
      }
      const text = readFile(path);

      if (text === null) {
        continue;
      }
      const res = objectsFromYaml(text, path);

      if (res.skipped) {
        skipped.push({ path, reason: res.skipped });
      }
      for (const o of res.objects) {
        const key = `${ o.type }/${ o.namespace || '' }/${ o.name }`;

        if (!seen.has(key)) {
          seen.add(key);
          objects.push(o);
        }
      }
    }
  }

  return {
    id,
    line,
    risk:              risk.title,
    related:           risk.related,
    id2025:            plain(id2025),
    nist:              plain(nist),
    noClusterControl:  /^\*\*None in the cluster/.test(control.trim()),
    beat:              plain(beat),
    evidence:          plain(evidence),
    gates:             splitList(gates),
    gap:               gapText(control),
    files:             files.map(({
      token, path, kind, resolved, note
    }) => ({
      token, path, kind, resolved, ...(note ? { note } : {})
    })),
    objects,
    skipped,
  };
}

/** Escalation reasons: the escalation list in the lab repo's CLAUDE.md, one key each. */
const ESCALATIONS = ['sub-processor', 'psa', 'neuvector-protect', 'support-line', 'data-tier', 'exposure'];
const FIXES = {
  pr: 'pr', checklist: 'checklist', 'needs triage': 'escalate'
};

/** Expand "G-KW-BP-1 to 5" into G-KW-BP-1 ... G-KW-BP-5; other ids pass through. */
function expandGateIds(ids) {
  return ids.flatMap((id) => {
    const m = /^(.*?)(\d+) to (\d+)$/.exec(id);

    if (!m) {
      return [id];
    }
    const out = [];

    for (let n = Number(m[2]); n <= Number(m[3]) && out.length < 50; n++) {
      out.push(`${ m[1] }${ n }`);
    }

    return out;
  });
}

const GATE_ID = /^([A-Z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*)(?:\s*\/\s*([A-Z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*))?\s*(.*)$/;

const ISO = '(\\d{4}-\\d{2}-\\d{2})';
const PASS_RE = new RegExp(`^(?:PASS|passed)[,:]?\\s+${ ISO }`, 'i');
const FAIL_RE = new RegExp(`^(?:FAIL|failed)[,:]?\\s+${ ISO }`, 'i');

/**
 * The recorded result of a gate, from the Status column of docs/gates.md
 * (0.5.0). Only a cell that starts with one of these is read; anything else,
 * a partial or a superseded result included, is "unknown", never a pass:
 *   **PASS, 2026-12-12** ...   passed 2026-12-08 ...   ->  pass, that date
 *   FAIL 2026-12-03 ...        failed 2026-12-03 ...   ->  fail, that date
 *   open                                               ->  open, no date
 */
function gateStatus(cell) {
  const text = plain(String(cell || '')).replace(/\*/g, '').trim();
  let m = PASS_RE.exec(text);

  if (m) {
    return { status: 'pass', date: m[1] };
  }
  m = FAIL_RE.exec(text);
  if (m) {
    return { status: 'fail', date: m[1] };
  }
  if (/^open\b/i.test(text)) {
    return { status: 'open', date: null };
  }

  return { status: 'unknown', date: null };
}

/**
 * Every gate row of docs/gates.md ("| Gate | Command | Pass when | Status |" tables),
 * keyed by gate id, with the recorded result of its Status cell (gateStatus). A row named "NV-4 / G-EGRESS Shadow-AI egress" is filed under both ids.
 */
function parseGates(md) {
  const gates = {};
  let inTable = false;

  for (const line of String(md || '').split('\n')) {
    if (!line.trim().startsWith('|')) {
      inTable = false;
      continue;
    }
    const cells = splitRow(line);

    if (/^gate$/i.test(plain(cells[0])) && /^command$/i.test(plain(cells[1] || ''))) {
      inTable = true;
      continue;
    }
    if (!inTable || /^-+$/.test(cells[0].replace(/[:\s]/g, ''))) {
      continue;
    }
    const m = GATE_ID.exec(plain(cells[0]));

    if (!m) {
      continue;
    }
    const g = {
      title: m[3] || '', command: plain(cells[1] || ''), passWhen: plain(cells[2] || ''), ...gateStatus(cells[3])
    };

    // The pass condition without its code spans, for the generator's word check only:
    // a literal such as the label key pod-security.kubernetes.io/enforce is not UI wording.
    Object.defineProperty(g, 'prose', { value: plain(String(cells[2] || '').replace(/`[^`]*`/g, ' ')), enumerable: false });

    [m[1], m[2]].filter(Boolean).forEach((id) => {
      if (!gates[id]) {
        gates[id] = g;
      }
    });
  }

  return gates;
}

/**
 * The optional "## Remediation" table of the matrix: per row, the open item, how it
 * is fixed (PR, Checklist or Needs triage), the gate that proves it, what done looks
 * like and, for Needs triage, which CLAUDE.md escalation it touches.
 */
function parseRemediation(md, gates, rowIds) {
  const lines = md.split('\n');
  const start = lines.findIndex((l) => /^##\s+Remediation/.test(l));

  if (start < 0) {
    return {};
  }
  let i = lines.findIndex((l, idx) => idx > start && l.trim().startsWith('|'));

  if (i < 0) {
    throw new Error('control-matrix.md: remediation table not found');
  }
  const header = splitRow(lines[i]).map((h) => plain(h).toLowerCase());
  const want = ['#', 'open item', 'fix', 'proof gate', 'done when', 'escalation'];

  if (want.some((w, idx) => header[idx] !== w)) {
    throw new Error(`control-matrix.md: unexpected remediation columns: ${ header.join(' | ') }`);
  }
  const out = {};

  for (i += 2; i < lines.length && lines[i].trim().startsWith('|'); i++) {
    const [id, item, fixCell, proofCell, done, escCell] = splitRow(lines[i]);
    const where = `control-matrix.md line ${ i + 1 }`;
    const fix = FIXES[plain(fixCell).toLowerCase()];
    const escalation = plain(escCell) === '-' ? null : plain(escCell);
    const proof = expandGateIds(splitList(proofCell));

    if (!rowIds.includes(id)) {
      throw new Error(`${ where }: ${ id } is not a matrix row`);
    }
    if (!fix) {
      throw new Error(`${ where }: fix must be PR, Checklist or Needs triage`);
    }
    if (escalation && !ESCALATIONS.includes(escalation)) {
      throw new Error(`${ where }: escalation must be one of ${ ESCALATIONS.join(', ') } or -`);
    }
    if ((fix === 'escalate') !== !!escalation) {
      throw new Error(`${ where }: Needs triage and an escalation go together`);
    }
    const unknown = proof.filter((g) => !gates[g]);

    if (unknown.length) {
      throw new Error(`${ where }: proof gate ${ unknown.join(', ') } is not in docs/gates.md`);
    }
    out[id] = {
      item: plain(item), fix, proof, doneWhen: plain(done), escalation
    };
  }

  return out;
}

/** Title, command and pass condition of every gate a row names, where docs/gates.md has it. */
function gateInfo(ids, gates) {
  const info = {};

  expandGateIds(ids).forEach((id) => {
    if (gates[id]) {
      info[id] = gates[id];
    }
  });

  return info;
}

module.exports = {
  TRACKED_KINDS,
  plain,
  splitRow,
  expandBraces,
  pathTokens,
  resolvePaths,
  objectsFromYaml,
  gapText,
  splitList,
  parseMatrix,
  splitRisk,
  buildRow,
  ESCALATIONS,
  expandGateIds,
  gateStatus,
  parseGates,
  parseRemediation,
  gateInfo,
};
