/**
 * Theme rules (0.5.0): no colour of the extension's own, every --ag-* token
 * points at a variable the shell's themes define, rules never use
 * --subtle-border (it equals --box-bg in modern dark, so hairlines vanish),
 * and every transition or animation sits inside
 * prefers-reduced-motion: no-preference.
 */
import fs from 'fs';
import path from 'path';

const PKG = path.join(__dirname, '..');
const SHELL = path.join(__dirname, '..', '..', '..', 'node_modules', '@rancher', 'shell', 'assets', 'styles');

/** Every file of the 0.5.0 surface: the page, its parts, the card and the shared stylesheet. */
const SURFACE = [
  'styles/ag.scss', 'pages/Controls.vue', 'components/AgRoot.vue', 'components/PageBar.vue', 'components/MostPressing.vue',
  'components/StatusFilter.vue', 'components/DriftLine.vue', 'components/TriageList.vue', 'components/GroupHeader.vue',
  'components/ControlRow.vue', 'components/PeekPanel.vue', 'components/ControlPeek.vue', 'components/ObjectRow.vue',
  'components/GateRow.vue', 'components/FixSection.vue', 'components/Prop.vue', 'components/SourceLine.vue',
  'components/EmptyRow.vue', 'components/StatusDot.vue', 'components/Bar.vue', 'components/DashboardCard.vue',
];

function styleOf(file: string): string {
  const text = fs.readFileSync(path.join(PKG, file), 'utf8');

  if (file.endsWith('.scss')) {
    return text;
  }

  return [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
}

const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

function shellVars(): Set<string> {
  const dirs = [path.join(SHELL, 'themes'), path.join(SHELL, 'base')];
  const out = new Set<string>();

  dirs.forEach((d) => fs.readdirSync(d).filter((f) => f.endsWith('.scss')).forEach((f) => {
    for (const m of fs.readFileSync(path.join(d, f), 'utf8').matchAll(/(--[\w-]+)\s*:/g)) {
      out.add(m[1]);
    }
  }));

  return out;
}

describe('theme', () => {
  it('covers every file of the surface', () => {
    const vue = fs.readdirSync(path.join(PKG, 'components')).filter((f) => f.endsWith('.vue')).map((f) => `components/${ f }`);
    const older = ['components/InForceChip.vue', 'components/ToneGlyph.vue', 'components/PrefetchPanel.vue', 'components/FactoryCard.vue'];

    expect(vue.filter((f) => !SURFACE.includes(f) && !older.includes(f))).toEqual([]);
  });

  it('has no hex or rgb colour in the surface styles', () => {
    const hits = SURFACE.flatMap((f) => strip(styleOf(f)).split('\n').map((line, i) => ({
      f, i, line
    })))
      .filter(({ line }) => /#[0-9a-fA-F]{3,8}\b|\brgba?\(/.test(line))
      .map(({ f, i, line }) => `${ f }:${ i + 1 }: ${ line.trim() }`);

    expect(hits).toEqual([]);
  });

  it('points every --ag-* token at a variable the shell themes define', () => {
    const vars = shellVars();
    const scss = strip(fs.readFileSync(path.join(PKG, 'styles', 'ag.scss'), 'utf8'));
    const tokens = [...scss.matchAll(/(--ag-[\w-]+)\s*:\s*([^;]+);/g)];

    expect(tokens.length).toBeGreaterThanOrEqual(14);
    const used = tokens.flatMap(([, , value]) => [...value.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));
    const missing = [...new Set(used)].filter((v) => !v.startsWith('--ag-') && !vars.has(v));

    expect(missing).toEqual([]);
  });

  it('never uses --subtle-border', () => {
    expect(SURFACE.filter((f) => strip(styleOf(f)).includes('--subtle-border'))).toEqual([]);
  });

  it('keeps every transition and animation inside prefers-reduced-motion: no-preference', () => {
    const bad: string[] = [];

    SURFACE.forEach((f) => {
      const css = strip(styleOf(f));
      // Remove the allowed blocks, then look for any motion left.
      const outside = css.replace(/@media\s*\(prefers-reduced-motion:\s*no-preference\)\s*\{(?:[^{}]|\{[^{}]*\})*\}/g, '');

      if (/\b(transition|animation)\s*:/.test(outside)) {
        bad.push(f);
      }
    });
    expect(bad).toEqual([]);
  });
});
