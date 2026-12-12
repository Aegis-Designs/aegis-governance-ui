/**
 * Kubernetes resource quantities ("1510m", "8Gi", "40") as plain numbers, so
 * used/hard can be compared. CPU comes back in cores, memory and storage in bytes.
 */

const BINARY: Record<string, number> = {
  Ki: 2 ** 10, Mi: 2 ** 20, Gi: 2 ** 30, Ti: 2 ** 40, Pi: 2 ** 50, Ei: 2 ** 60
};
const DECIMAL: Record<string, number> = {
  n: 1e-9, u: 1e-6, m: 1e-3, '': 1, k: 1e3, K: 1e3, M: 1e6, G: 1e9, T: 1e12, P: 1e15, E: 1e18
};

export function parseQuantity(q: unknown): number | undefined {
  if (typeof q === 'number') {
    return q;
  }
  if (typeof q !== 'string') {
    return undefined;
  }
  const m = q.trim().match(/^([+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)(Ki|Mi|Gi|Ti|Pi|Ei|n|u|m|k|K|M|G|T|P|E)?$/);

  if (!m) {
    return undefined;
  }
  const n = Number(m[1]);
  const unit = m[2] || '';

  return n * (BINARY[unit] ?? DECIMAL[unit]);
}

/** Short human form for a quota cell: cores for CPU, Gi for bytes, plain count otherwise. */
export function formatQuantity(resource: string, value: number | undefined): string {
  if (value === undefined) {
    return '-';
  }
  const round = (n: number) => String(Math.round(n * 100) / 100);

  if (/cpu$/.test(resource)) {
    return round(value);
  }
  if (/(memory|storage)$/.test(resource)) {
    return `${ round(value / 2 ** 30) }Gi`;
  }

  return round(value);
}
