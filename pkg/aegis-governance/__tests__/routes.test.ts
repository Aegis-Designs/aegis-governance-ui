/**
 * Routes (0.5.0): controls and controls/:id, the ledger path as an alias, the
 * ?row= and ?fix= links from before 0.5.0, and the hidden Software Factory
 * route landing on Controls. A plain URL must carry params.product, or
 * Rancher's getProductFromRoute shows "Product aegis not found" (seen live
 * 2026-12-12 from the dashboard card).
 */
import { createRouter, createMemoryHistory } from 'vue-router';
import routes, { CONTROLS_ROUTE } from '../routing/routes';
import { FACTORY_PAGE, PRODUCT } from '../types';

function router() {
  return createRouter({ history: createMemoryHistory(), routes: routes as any });
}

const BASE = `/c/local/${ PRODUCT }`;

describe('controls routes', () => {
  it('a plain URL resolves with params.product set', () => {
    const r = router().resolve(`${ BASE }/controls`);

    expect(r.name).toBe(CONTROLS_ROUTE);
    expect(r.params.product).toBe(PRODUCT);
    expect(r.params.cluster).toBe('local');
  });

  it('controls/:id names the open control', () => {
    const r = router().resolve(`${ BASE }/controls/C04`);

    expect(r.name).toBe(CONTROLS_ROUTE);
    expect(r.params.id).toBe('C04');
  });

  it('a named route keeps the same URL, with or without an id', () => {
    expect(router().resolve({ name: CONTROLS_ROUTE, params: { cluster: 'local', product: PRODUCT } }).fullPath).toBe(`${ BASE }/controls`);
    expect(router().resolve({
      name:   CONTROLS_ROUTE,
      params: {
        cluster: 'local', product: PRODUCT, id: 'C12'
      }
    }).fullPath).toBe(`${ BASE }/controls/C12`);
  });

  it('the old ledger path is an alias of the same route', () => {
    const r = router().resolve(`${ BASE }/ledger`);

    expect(r.name).toBe(CONTROLS_ROUTE);
    expect(r.params.product).toBe(PRODUCT);
    expect(router().resolve(`${ BASE }/ledger/C04`).params.id).toBe('C04');
  });

  it('?row= opens that control at controls/:id', async() => {
    const rt = router();

    await rt.push(`${ BASE }/ledger?row=C04&status=gap`);
    expect(rt.currentRoute.value.params.id).toBe('C04');
    expect(rt.currentRoute.value.query).toEqual({ status: 'gap' });
    expect(rt.currentRoute.value.path).toBe(`${ BASE }/controls/C04`);
  });

  it('?fix= opens that control and keeps fix, so the peek lands on How to fix', async() => {
    const rt = router();

    await rt.push(`${ BASE }/ledger?fix=C10`);
    expect(rt.currentRoute.value.params.id).toBe('C10');
    expect(rt.currentRoute.value.query.fix).toBe('C10');
  });

  it('the product root lands on Controls', async() => {
    const rt = router();

    await rt.push(BASE);
    expect(rt.currentRoute.value.name).toBe(CONTROLS_ROUTE);
  });

  it('the hidden Software Factory route lands on Controls until its data exists', async() => {
    const rt = router();

    await rt.push(`${ BASE }/${ FACTORY_PAGE }`);
    expect(rt.currentRoute.value.name).toBe(CONTROLS_ROUTE);
    expect(rt.currentRoute.value.params.product).toBe(PRODUCT);
  });

  it('matches no other product', () => {
    expect(router().resolve('/c/local/kubewarden/controls').matched).toHaveLength(0);
  });
});
