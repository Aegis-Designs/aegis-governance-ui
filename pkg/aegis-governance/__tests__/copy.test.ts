/**
 * House words. 0.3 banned effective and enforce(d|ment|ing) everywhere in the
 * UI source. 0.5.0 adds ledger, beat, fixture and the em dash to everything
 * shown: every COPY value, every l10n string, and the rendered text of the
 * Controls page, the dashboard card and the list-page chip. Code names such as
 * LEDGER_PAGE and utils/ledger.ts are not shown, so the source-line scan keeps
 * only the old words.
 */
import fs from 'fs';
import path from 'path';
import YAML from 'yaml';
import { mount } from '@vue/test-utils';
import { COPY } from '../utils/copy';
import DashboardCard from '../components/DashboardCard.vue';
import InForceChip from '../components/InForceChip.vue';
import { makeStore, mountControls, STUBS, flush } from './harness';

const PKG = path.join(__dirname, '..');
const OLD = /\b(effective(ly)?|enforced?|enforcement|enforcing)\b/i;
const SHOWN = /\b(effective(ly)?|enforced?|enforcement|enforcing|ledgers?|beats?|fixtures?)\b|—/i;

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);

    if (d.isDirectory()) {
      return ['node_modules', '__tests__'].includes(d.name) ? [] : files(p);
    }

    return /\.(ts|vue|yaml|json)$/.test(d.name) ? [p] : [];
  });
}

/** Every string a COPY value can produce: plain strings, and functions called with sample arguments. */
function strings(v: unknown, at = 'COPY'): { at: string; text: string }[] {
  if (typeof v === 'string') {
    return [{ at, text: v }];
  }
  if (typeof v === 'function') {
    const out = [(v as any)('X', 'Y', 'Z'), (v as any)(2, 3, 1), (v as any)(1, 1, 0), (v as any)()];

    return out.flatMap((o, i) => strings(o, `${ at }(${ i })`));
  }
  if (Array.isArray(v)) {
    return v.flatMap((x, i) => strings(x, `${ at }[${ i }]`));
  }
  if (v && typeof v === 'object') {
    return Object.entries(v).flatMap(([k, x]) => strings(x, `${ at }.${ k }`));
  }

  return [];
}

describe('house words', () => {
  it('no UI source line says "effective" or "enforced"', () => {
    const hits = files(PKG)
      .filter((f) => !f.endsWith('controls.json')) // lab text, checked below
      .flatMap((f) => fs.readFileSync(f, 'utf8').split('\n').map((line, i) => ({
        f, i, line
      })))
      .filter(({ line }) => OLD.test(line))
      .map(({ f, i, line }) => `${ path.relative(PKG, f) }:${ i + 1 }: ${ line.trim() }`);

    expect(hits).toEqual([]);
  });

  it('no COPY value says ledger, beat, fixture, an old word, or uses an em dash', () => {
    const all = strings(COPY);

    expect(all.length).toBeGreaterThan(300);
    expect(all.filter((s) => SHOWN.test(s.text)).map((s) => `${ s.at }: ${ s.text }`)).toEqual([]);
  });

  it('no l10n string does either', () => {
    const dir = path.join(PKG, 'l10n');
    const all = fs.readdirSync(dir).flatMap((f) => strings(YAML.parse(fs.readFileSync(path.join(dir, f), 'utf8')), f));

    expect(all.length).toBeGreaterThan(0);
    expect(all.filter((s) => SHOWN.test(s.text))).toEqual([]);
  });

  it('the sample map does not bring the words in through any field the UI shows', () => {
    const doc = JSON.parse(fs.readFileSync(path.join(PKG, 'data', 'sample-controls.json'), 'utf8'));
    // 0.5.0 shows no beat field; it stays in the map for the run of show.
    const shown = doc.rows.flatMap((r: any) => [
      r.risk, r.related, r.id2025, r.nist, r.gap, ...r.gates, ...r.files.map((f: any) => f.path),
      r.remedy?.item || '', r.remedy?.doneWhen || '',
      ...Object.values(r.gateInfo || {}).flatMap((g: any) => [g.title, g.passWhen]),
    ]);

    expect(shown.filter((t: string) => SHOWN.test(t))).toEqual([]);
  });
});

describe('rendered text', () => {
  it('the Controls page, its peek on every kind of control, and the drift list say none of the words', async() => {
    for (const id of ['C01', 'C04', 'C06', 'C07', 'C10', 'C12', 'C14']) {
      const { w } = await mountControls({ params: { id } });

      w.findAll('details').forEach((d) => d.element.setAttribute('open', ''));
      await flush();
      expect({ id, hit: (w.text().match(SHOWN) || [''])[0] }).toEqual({ id, hit: '' });
      w.unmount();
    }
  });

  it('the page without a map, and with a live map, says none of them either', async() => {
    const none = await mountControls({ store: makeStore({ fixtures: false }) });

    expect(none.w.text()).not.toMatch(SHOWN);
    const live = await mountControls({ store: makeStore({ fixtures: false, map: true }) });

    expect(live.w.text()).not.toMatch(SHOWN);
  });

  it('the dashboard card says none of them', () => {
    for (const store of [makeStore({ fixtures: false, map: true }), makeStore({ fixtures: false })]) {
      const w = mount(DashboardCard, { global: { mocks: { $store: store, $route: { params: { cluster: 'local' } } }, stubs: STUBS } });

      expect(w.text()).not.toMatch(SHOWN);
    }
  });

  it('the list-page chip and its popover say none of them', async() => {
    const w = mount(InForceChip, {
      props: {
        chip:       {
          tone: 'ok', text: 'protect · reachable', facts: [{ label: 'mode', value: 'protect' }]
        },
        rows:       [{ id: 'C04', risk: 'LLM04:2026 Supply Chain' }],
        commitText: 'bundle sample-admission @f1c7f1c',
        ledgerTo:   (id: string) => ({ name: 'x', params: { id } }),
      },
      global: { stubs: STUBS },
    });

    await w.find('button').trigger('click');
    expect(w.text()).toContain('Controls');
    expect(w.text()).toContain('Open in AI Governance');
    expect(w.text()).not.toMatch(SHOWN);
  });
});
