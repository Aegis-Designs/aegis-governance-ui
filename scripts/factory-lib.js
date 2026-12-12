/**
 * Pure helpers for scripts/gen-factory.js.
 *
 * They turn change records (factory/changes/<id>/change.yaml, schema
 * aegis-factory-change/v1), read from a Git tree at one pinned commit, into the
 * changes of the extension's change map. Nothing here touches the network or
 * the cluster, and nothing here supplies a live state: the extension reads
 * that from the cluster.
 *
 * The map carries only what the Factory page shows. The requester is left
 * out on purpose: a person's address has no place in a cluster ConfigMap.
 */
const YAML = require('yaml');

const SCHEMA = 'aegis-factory-change/v1';
const CHANGES_DIR = 'factory/changes';
const ID_RE = /^[a-z0-9]([a-z0-9-]{0,30}[a-z0-9])?$/;
const STATUSES = ['requested', 'planned', 'building', 'review', 'preview', 'released', 'closed', 'rejected'];
const REQUIRED = ['schema', 'id', 'title', 'status', 'requester', 'author', 'tenant', 'dataClass', 'issue', 'branch', 'created'];
const ALLOWED = [...REQUIRED, 'example', 'preview', 'gates'];
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const UTC_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const GATE_RE = /^G-[A-Z0-9-]+$/;

/** Change ids found in a tree listing: folders directly under factory/changes/ that hold a change.yaml. */
function changeIds(tree) {
  const ids = new Set();

  for (const f of tree) {
    const m = f.match(/^factory\/changes\/([^/]+)\/change\.yaml$/);

    if (m) {
      ids.add(m[1]);
    }
  }

  return [...ids].sort();
}

/**
 * Parse and check one change.yaml. Returns { change } or { errors }. The rules
 * follow the record schema the lab lints (docs/contract.md "Software factory"),
 * so a record the lab accepts maps cleanly and a broken one stops the run.
 */
function parseChange(id, text, tree) {
  const where = `${ CHANGES_DIR }/${ id }/change.yaml`;
  const errors = [];
  let docs;

  try {
    docs = YAML.parseAllDocuments(text).map((d) => {
      if (d.errors.length) {
        throw d.errors[0];
      }

      return d.toJSON();
    });
  } catch (e) {
    return { errors: [`${ where }: does not parse as YAML: ${ e.message }`] };
  }
  if (docs.length !== 1 || !docs[0] || typeof docs[0] !== 'object' || Array.isArray(docs[0])) {
    return { errors: [`${ where }: must hold one YAML mapping`] };
  }
  const c = docs[0];
  const err = (m) => errors.push(`${ where }: ${ m }`);

  REQUIRED.filter((k) => !(k in c)).forEach((k) => err(`required key ${ k } is missing`));
  Object.keys(c).filter((k) => !ALLOWED.includes(k)).forEach((k) => err(`unknown key ${ k }`));
  if (c.schema !== SCHEMA) {
    err(`schema must be ${ SCHEMA }`);
  }
  if (typeof c.id !== 'string' || !ID_RE.test(c.id)) {
    err('id must be lowercase letters, digits and hyphens, at most 32 characters');
  } else if (c.id !== id) {
    err(`id ${ c.id } must equal the folder name`);
  }
  if (typeof c.title !== 'string' || !c.title.trim() || c.title.length > 80) {
    err('title must be a string of 1 to 80 characters');
  }
  if (!STATUSES.includes(c.status)) {
    err(`status must be one of ${ STATUSES.join(', ') }`);
  }
  if (!['agent', 'human'].includes(c.author)) {
    err('author must be agent or human');
  }
  if (typeof c.tenant !== 'string' || !ID_RE.test(c.tenant)) {
    err('tenant must be a name like tenant-a');
  }
  if (!['T0', 'T1', 'T2'].includes(c.dataClass)) {
    err('dataClass must be T0, T1 or T2');
  }
  if (!Number.isInteger(c.issue) || c.issue < 0) {
    err('issue must be a whole number, 0 when there is none');
  }
  if (c.branch !== `factory/${ id }`) {
    err(`branch must be factory/${ id }`);
  }
  if (typeof c.created !== 'string' || !DAY_RE.test(c.created)) {
    err('created must be a quoted YYYY-MM-DD date');
  }
  if ('example' in c && typeof c.example !== 'boolean') {
    err('example must be true or false');
  }
  if ('gates' in c && (!Array.isArray(c.gates) || !c.gates.every((g) => typeof g === 'string' && GATE_RE.test(g)))) {
    err('gates must be a list of gate ids like G-FACTORY-1');
  }
  let preview = null;

  if ('preview' in c) {
    const p = c.preview;

    if (!p || typeof p !== 'object' || Object.keys(p).sort().join(',') !== 'expiresAt,namespace') {
      err('preview must hold exactly namespace and expiresAt');
    } else if (p.namespace !== `pv-${ id }`) {
      err(`preview.namespace must be pv-${ id }`);
    } else if (typeof p.expiresAt !== 'string' || !UTC_RE.test(p.expiresAt)) {
      err('preview.expiresAt must be a quoted UTC time like 2026-12-19T00:00:00Z');
    } else {
      preview = { namespace: p.namespace, expiresAt: p.expiresAt };
    }
  }
  if (errors.length) {
    return { errors };
  }
  const spec = `${ CHANGES_DIR }/${ id }/spec.md`;

  return {
    change: {
      id,
      title:     c.title.trim(),
      status:    c.status,
      author:    c.author,
      tenant:    c.tenant,
      dataClass: c.dataClass,
      issue:     c.issue,
      branch:    c.branch,
      created:   c.created,
      example:   c.example === true,
      gates:     [...(c.gates || [])],
      preview,
      files:     { record: where, spec: tree.includes(spec) ? spec : null },
    },
  };
}

/** Every change record in the tree, in id order. Throws with every error found. */
function buildChanges(tree, readFile) {
  const changes = [];
  const errors = [];

  for (const id of changeIds(tree)) {
    if (!ID_RE.test(id)) {
      errors.push(`${ CHANGES_DIR }/${ id }: the folder name is not a valid change id`);
      continue;
    }
    const text = readFile(`${ CHANGES_DIR }/${ id }/change.yaml`);
    const r = parseChange(id, text || '', tree);

    if (r.errors) {
      errors.push(...r.errors);
    } else {
      changes.push(r.change);
    }
  }
  if (errors.length) {
    const e = new Error(errors.join('\n'));

    e.errors = errors;
    throw e;
  }

  return changes;
}

/** An https URL with a host and nothing a ConfigMap reader could trip on, or null. */
function cleanUrl(url) {
  if (url === undefined || url === null || url === '') {
    return null;
  }
  if (typeof url !== 'string' || !/^https:\/\/[A-Za-z0-9.-]+(:\d+)?(\/[\w./%#?=&-]*)?$/.test(url)) {
    throw new Error(`not an https URL: ${ url }`);
  }

  return url;
}

module.exports = {
  SCHEMA,
  CHANGES_DIR,
  STATUSES,
  changeIds,
  parseChange,
  buildChanges,
  cleanUrl,
};
