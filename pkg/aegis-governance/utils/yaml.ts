/**
 * A small YAML printer for plain JSON values, used to show a live spec in the
 * row drawer. It only prints; it never parses. Strings that YAML would read as
 * something else are quoted.
 */

// A plain scalar starts with a letter, digit, '_' or '/', never with a YAML indicator ('-', '@', '.', ...).
const PLAIN = /^[A-Za-z0-9_/][A-Za-z0-9 _./@()-]*$/;
const RESERVED = /^(true|false|yes|no|on|off|null|~|y|n|\.inf|\.nan)$/i;

function scalar(v: unknown): string {
  if (v === null || v === undefined) {
    return 'null';
  }
  if (typeof v === 'number' || typeof v === 'boolean') {
    return String(v);
  }
  const s = String(v);

  if (s === '' || !PLAIN.test(s) || RESERVED.test(s) || /^[-+]?(\d|\.\d)/.test(s) || s.endsWith(' ')) {
    return JSON.stringify(s);
  }

  return s;
}

function isScalar(v: unknown): boolean {
  return v === null || typeof v !== 'object';
}

function key(k: string): string {
  return PLAIN.test(k) && !RESERVED.test(k) && !k.includes(' ') ? k : JSON.stringify(k);
}

function emit(v: unknown, indent: number, out: string[]): void {
  const pad = ' '.repeat(indent);

  if (Array.isArray(v)) {
    if (!v.length) {
      out[out.length - 1] += ' []';

      return;
    }
    for (const item of v) {
      if (isScalar(item)) {
        out.push(`${ pad }- ${ scalar(item) }`);
      } else if (Array.isArray(item)) {
        out.push(`${ pad }-`);
        emit(item, indent + 2, out);
      } else {
        const entries = Object.entries(item as Record<string, unknown>).filter(([, x]) => x !== undefined);

        if (!entries.length) {
          out.push(`${ pad }- {}`);
          continue;
        }
        entries.forEach(([k, x], i) => {
          const lead = i === 0 ? `${ pad }- ` : `${ pad }  `;

          if (isScalar(x)) {
            out.push(`${ lead }${ key(k) }: ${ scalar(x) }`);
          } else {
            out.push(`${ lead }${ key(k) }:`);
            emit(x, indent + 4, out);
          }
        });
      }
    }

    return;
  }
  if (v && typeof v === 'object') {
    const entries = Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined);

    if (!entries.length) {
      out[out.length - 1] += ' {}';

      return;
    }
    for (const [k, x] of entries) {
      if (isScalar(x)) {
        out.push(`${ pad }${ key(k) }: ${ scalar(x) }`);
      } else {
        out.push(`${ pad }${ key(k) }:`);
        emit(x, indent + 2, out);
      }
    }

    return;
  }
  out.push(`${ pad }${ scalar(v) }`);
}

export function toYaml(value: unknown, rootKey = 'spec'): string {
  const out: string[] = [`${ rootKey }:`];

  if (isScalar(value)) {
    out[0] += ` ${ scalar(value) }`;
  } else {
    emit(value, 2, out);
  }

  return `${ out.join('\n') }\n`;
}
