import fs from 'fs';
import path from 'path';

const PKG = path.join(__dirname, '..');
const BANNED = /\b(effective(ly)?|enforced?|enforcement|enforcing)\b/i;

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);

    if (d.isDirectory()) {
      return ['node_modules', '__tests__'].includes(d.name) ? [] : files(p);
    }

    return /\.(ts|vue|yaml|json)$/.test(d.name) ? [p] : [];
  });
}

describe('house words', () => {
  it('no UI source says "effective" or "enforced"', () => {
    const hits = files(PKG)
      .filter((f) => !f.endsWith('controls.json')) // lab text, shown verbatim in the drawer, checked below
      .flatMap((f) => fs.readFileSync(f, 'utf8').split('\n').map((line, i) => ({
        f, i, line
      })))
      .filter(({ line }) => BANNED.test(line))
      .map(({ f, i, line }) => `${ path.relative(PKG, f) }:${ i + 1 }: ${ line.trim() }`);

    expect(hits).toEqual([]);
  });

  it('the generated map does not bring the words in through any field the UI shows', () => {
    const doc = JSON.parse(fs.readFileSync(path.join(PKG, 'data', 'sample-controls.json'), 'utf8'));
    const shown = doc.rows.flatMap((r: any) => [r.risk, r.related, r.id2025, r.beat, r.evidence, r.gap, ...r.gates, ...r.files.map((f: any) => f.path)]);

    expect(shown.filter((t: string) => BANNED.test(t))).toEqual([]);
  });
});
