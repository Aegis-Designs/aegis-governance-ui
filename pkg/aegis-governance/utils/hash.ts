/**
 * Stable hash of an object's spec. Key order does not matter, array order does.
 * FNV-1a over a canonical JSON string: fast, no crypto, enough to tell "same as
 * the load copy" from "different". It is never shown as a security property.
 */

export function stableStringify(value: unknown): string {
  if (value === undefined) {
    return 'undefined';
  }
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${ value.map((v) => (v === undefined ? 'null' : stableStringify(v))).join(',') }]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).filter((k) => obj[k] !== undefined).sort();

  return `{${ keys.map((k) => `${ JSON.stringify(k) }:${ stableStringify(obj[k]) }`).join(',') }}`;
}

export function fnv1a(text: string): string {
  let h = 0x811c9dc5;

  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }

  return h.toString(16).padStart(8, '0');
}

export function specHash(spec: unknown): string {
  return fnv1a(stableStringify(spec ?? null));
}
