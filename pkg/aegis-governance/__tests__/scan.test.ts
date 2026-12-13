/**
 * A tripwire copy of the lab's validate.sh step 22 bundle scan (rule (f), D-79),
 * so a change here fails before the lab ever reads the .tgz. The DENY, store
 * and host lists are copied from r620-suse-ai-lab scripts/validate.sh, the
 * UI_SCAN_PY block ("validate.sh step 22 raw UIPlugin bundle scanner"), as of
 * 2026-12-13. Keep them in step with it. The lab's scan of the pinned .tgz is
 * the gate; this is not.
 *
 * It runs on the extension's source (comments removed, tests left out) and,
 * when a build exists, on every .js file under dist-pkg/aegis-governance-<ver>/.
 */
import fs from 'fs';
import path from 'path';

const PKG = path.join(__dirname, '..');
const ROOT = path.join(PKG, '..', '..');

const DENY: [RegExp, string][] = [
  [/(?<![\w$])fetch\(/, 'fetch('],
  [/XMLHttpRequest/, 'XMLHttpRequest'],
  [/WebSocket/, 'WebSocket'],
  [/EventSource/, 'EventSource'],
  [/sendBeacon/, 'sendBeacon'],
  [/importScripts/, 'importScripts'],
  [/(?<![\w$.])eval\(/, 'eval('],
  [/new Function\((?!"return this"\))/, 'new Function (other than the globalThis shim)'],
  [/innerHTML|outerHTML|insertAdjacentHTML|document\.write/, 'raw HTML insertion'],
  [/\bv-html\b/, 'v-html'],
  [/\.(?:save|remove|doAction)\(/, 'a model write (.save, .remove or .doAction)'],
  [/window\.open|postMessage/, 'window.open or postMessage'],
];
const STORE_OK = new Set(['cluster/all', 'cluster/byId', 'cluster/find', 'cluster/findAll', 'cluster/haveAll', 'cluster/schemaFor']);
const STORE_RE = /["'`]((?:cluster|management|rancher|harvester|epinio|catalog|plugins|prefs|auth)\/[A-Za-z]+)["'`]/g;
const HOST_OK = new Set(['feross.org', 'example.com', 'github.com']);
const HOST_RE = /\b(?:https?|wss?):\/\/([A-Za-z0-9.-]+)/g;

function scan(name: string, text: string): string[] {
  const out: string[] = [];

  DENY.forEach(([rx, what]) => {
    if (rx.test(text)) {
      out.push(`${ name } calls ${ what }`);
    }
  });
  [...new Set([...text.matchAll(STORE_RE)].map((m) => m[1]))].filter((s) => !STORE_OK.has(s)).forEach((s) => out.push(`${ name } names store action ${ s }`));
  [...new Set([...text.matchAll(HOST_RE)].map((m) => m[1]))].filter((h) => !HOST_OK.has(h)).forEach((h) => out.push(`${ name } names host ${ h }`));

  return out;
}

function files(dir: string, re: RegExp): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);

    if (d.isDirectory()) {
      return ['node_modules', '__tests__'].includes(d.name) ? [] : files(p, re);
    }

    return re.test(d.name) ? [p] : [];
  });
}

/** Comments out, so a source link in a comment is not read as a call. Strings stay. */
const noComments = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1').replace(/<!--[\s\S]*?-->/g, '');

describe('step 22 scan, tripwire', () => {
  it('catches each planted fault and passes a clean line', () => {
    const clean = 'function p(){return this.prefetch()};try{return this||new Function("return this")()}catch(e){};d("cluster/findAll");d("aegis/prefetch");var u="https://github.com/x/y";el.classList.toggle("a",false);w.removeEventListener("keydown",f)';

    expect(scan('clean', clean)).toEqual([]);
    const faults = [
      'fetch("/v1/secrets")', 'new XMLHttpRequest()', 'new WebSocket(u)', 'navigator.sendBeacon(u)', 'eval(x)', 'new Function(x)',
      'el.innerHTML=x', 'm.save()', 'el.classList.remove("a")', 'd("cluster/request")', 'd("prefs/set")', 'var h="https://evil.example.net/x"', 'window.open(u)',
    ];

    expect(faults.filter((f) => !scan('f', `${ clean };${ f }`).length)).toEqual([]);
  });

  it('the source names no denied call, store action or host', () => {
    const hits = files(PKG, /\.(ts|vue)$/).flatMap((f) => scan(path.relative(PKG, f), noComments(fs.readFileSync(f, 'utf8'))));

    expect(hits).toEqual([]);
  });

  it('the built bundle, when there is one, names none either', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const ver = require('../package.json').version;
    const dir = path.join(ROOT, 'dist-pkg', `aegis-governance-${ ver }`);

    if (!fs.existsSync(dir)) {
      return;
    }
    const js = files(dir, /\.js$/);

    expect(js.length).toBeGreaterThan(0);
    expect(js.flatMap((f) => scan(path.relative(dir, f), fs.readFileSync(f, 'utf8')))).toEqual([]);
  });
});
