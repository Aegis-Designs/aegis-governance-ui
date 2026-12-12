/**
 * Regression: a plain URL to the Ledger must carry params.product, or Rancher's
 * getProductFromRoute falls back to the route name up to the first hyphen and
 * shows "Product aegis not found" (seen live 2026-12-12 from the dashboard card).
 */
import { createRouter, createMemoryHistory } from 'vue-router';
import routes from '../routing/routes';
import { FACTORY_PAGE, LEDGER_PAGE, PRODUCT } from '../types';

function router() {
  return createRouter({ history: createMemoryHistory(), routes: routes as any });
}

describe('ledger routes', () => {
  it('a plain URL resolves with params.product set', () => {
    const r = router().resolve(`/c/local/${ PRODUCT }/${ LEDGER_PAGE }?row=C01`);

    expect(r.name).toBe(`c-cluster-${ PRODUCT }-${ LEDGER_PAGE }`);
    expect(r.params.product).toBe(PRODUCT);
    expect(r.params.cluster).toBe('local');
    expect(r.query.row).toBe('C01');
  });

  it('a named route keeps the same URL', () => {
    const r = router().resolve({ name: `c-cluster-${ PRODUCT }-${ LEDGER_PAGE }`, params: { cluster: 'local', product: PRODUCT } });

    expect(r.fullPath).toBe(`/c/local/${ PRODUCT }/${ LEDGER_PAGE }`);
  });

  it('the Factory page has a plain URL too', () => {
    const r = router().resolve(`/c/local/${ PRODUCT }/${ FACTORY_PAGE }`);

    expect(r.name).toBe(`c-cluster-${ PRODUCT }-${ FACTORY_PAGE }`);
    expect(r.params.product).toBe(PRODUCT);
  });

  it('matches no other product', () => {
    expect(router().resolve('/c/local/kubewarden/ledger').matched).toHaveLength(0);
  });
});
