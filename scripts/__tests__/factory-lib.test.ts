/* eslint-disable @typescript-eslint/no-var-requires */
/**
 * scripts/factory-lib.js: change records in, map changes out. Every record
 * here is synthetic (example.com style), as the repo is public.
 */
const lib = require('../factory-lib');

const GOOD = [
  'schema: aegis-factory-change/v1',
  'id: sample-1',
  'example: true',
  'title: Add a sample page',
  'status: preview',
  'requester: alice@example.com',
  'author: agent',
  'tenant: tenant-a',
  'dataClass: T2',
  'issue: 7',
  'branch: factory/sample-1',
  'created: "2026-01-02"',
  'preview:',
  '  namespace: pv-sample-1',
  '  expiresAt: "2026-01-09T00:00:00Z"',
  'gates:',
  '  - G-SAMPLE-1',
  '',
].join('\n');

const TREE = [
  'factory/changes/sample-1/change.yaml',
  'factory/changes/sample-1/spec.md',
  'factory/changes/sample-2/change.yaml',
  'factory/changes/README.md',
];

const swap = (from: string, to: string) => GOOD.replace(from, to);

describe('change records', () => {
  it('finds the change folders under factory/changes/ only', () => {
    expect(lib.changeIds(TREE)).toEqual(['sample-1', 'sample-2']);
    expect(lib.changeIds(['factory/previews/sample-1/a.yaml', 'other/changes/x/change.yaml'])).toEqual([]);
  });

  it('maps a good record to the fields the page shows, without the requester', () => {
    const { change, errors } = lib.parseChange('sample-1', GOOD, TREE);

    expect(errors).toBeUndefined();
    expect(change).toEqual({
      id:        'sample-1',
      title:     'Add a sample page',
      status:    'preview',
      author:    'agent',
      tenant:    'tenant-a',
      dataClass: 'T2',
      issue:     7,
      branch:    'factory/sample-1',
      created:   '2026-01-02',
      example:   true,
      gates:     ['G-SAMPLE-1'],
      preview:   { namespace: 'pv-sample-1', expiresAt: '2026-01-09T00:00:00Z' },
      files:     { record: 'factory/changes/sample-1/change.yaml', spec: 'factory/changes/sample-1/spec.md' },
    });
    expect(JSON.stringify(change)).not.toContain('alice');
  });

  it('records a missing spec as null, and a record without preview or gates', () => {
    const text = GOOD.replace(/preview:\n.*\n.*\n/, '').replace(/gates:\n.*\n/, '').replace(/sample-1/g, 'sample-2');
    const { change } = lib.parseChange('sample-2', text, TREE);

    expect(change.files.spec).toBeNull();
    expect(change.preview).toBeNull();
    expect(change.gates).toEqual([]);
  });

  const broken: [string, string, RegExp][] = [
    ['wrong schema', swap('aegis-factory-change/v1', 'other/v1'), /schema must be/],
    ['id not the folder', swap('id: sample-1', 'id: sample-9'), /must equal the folder name/],
    ['unknown key', `${ GOOD }apiVersion: v1\n`, /unknown key apiVersion/],
    ['missing key', swap('tenant: tenant-a\n', ''), /required key tenant/],
    ['bad status', swap('status: preview', 'status: shipped'), /status must be one of/],
    ['bad author', swap('author: agent', 'author: bot'), /author must be/],
    ['data class above T2', swap('dataClass: T2', 'dataClass: T3'), /dataClass must be/],
    ['issue not a number', swap('issue: 7', 'issue: "7"'), /issue must be/],
    ['wrong branch', swap('branch: factory/sample-1', 'branch: main'), /branch must be factory\/sample-1/],
    ['bad date', swap('created: "2026-01-02"', 'created: "Jan 2"'), /created must be/],
    ['preview namespace', swap('namespace: pv-sample-1', 'namespace: default'), /preview.namespace must be pv-sample-1/],
    ['preview time', swap('"2026-01-09T00:00:00Z"', '"next week"'), /expiresAt must be/],
    ['bad gate', swap('- G-SAMPLE-1', '- run the tests'), /gates must be/],
    ['two documents', `${ GOOD }---\nid: x\n`, /one YAML mapping/],
    ['not YAML', 'id: [unclosed', /does not parse as YAML/],
  ];

  it.each(broken)('refuses a record with %s', (_name, text, re) => {
    const r = lib.parseChange('sample-1', text, TREE);

    expect(r.change).toBeUndefined();
    expect(r.errors.join('\n')).toMatch(re);
  });

  it('builds every record and reports all problems at once', () => {
    const files: Record<string, string> = {
      'factory/changes/sample-1/change.yaml': GOOD,
      'factory/changes/sample-2/change.yaml': swap('status: preview', 'status: nope').replace(/sample-1/g, 'sample-2'),
    };

    expect(() => lib.buildChanges(TREE, (p: string) => files[p] ?? null)).toThrow(/sample-2\/change.yaml: status must be one of/);
    files['factory/changes/sample-2/change.yaml'] = GOOD.replace(/sample-1/g, 'sample-2');
    expect(lib.buildChanges(TREE, (p: string) => files[p] ?? null).map((c: any) => c.id)).toEqual(['sample-1', 'sample-2']);
  });

  it('gives no changes for a tree without factory/changes/', () => {
    expect(lib.buildChanges(['README.md'], () => null)).toEqual([]);
  });

  it('accepts only a plain https URL for SUSE Observability', () => {
    expect(lib.cleanUrl(undefined)).toBeNull();
    expect(lib.cleanUrl('https://observability.example.com')).toBe('https://observability.example.com');
    expect(() => lib.cleanUrl('http://observability.example.com')).toThrow();
    expect(() => lib.cleanUrl('javascript:alert(1)')).toThrow();
    expect(() => lib.cleanUrl('https://a.example.com/"><x')).toThrow();
  });
});
