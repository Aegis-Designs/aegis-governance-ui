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

  for (const ch of line.trim().replace(/^\|/, '').replace(/\|$/, '')) {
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
};
