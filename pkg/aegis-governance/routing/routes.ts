import Controls from '../pages/Controls.vue';
import { CONTROLS_PAGE, FACTORY_PAGE, LEDGER_PAGE, PRODUCT } from '../types';

const meta = { product: PRODUCT, pkg: PRODUCT };

// `product` must be a path param. Rancher's getProductFromRoute reads
// route.params.product first and otherwise takes the route name up to the
// first hyphen ("aegis"), and Vue Router 4 drops params that are not in the
// path. So a plain URL (the dashboard card's link, a reload, a bookmark) hit
// "Product aegis not found". The regex pins the segment to the one literal.
const PRODUCT_SEGMENT = `:product(${ PRODUCT })`;
const BASE = `/c/:cluster/${ PRODUCT_SEGMENT }`;

export const CONTROLS_ROUTE = `c-cluster-${ PRODUCT }-${ CONTROLS_PAGE }`;

/**
 * Links from before 0.5.0 carried the open row in the query: ?row=C04 opened
 * the drawer and ?fix=C04 the Fix brief. Both now open the peek at
 * controls/C04, and ?fix= keeps it on "How to fix".
 */
export function legacyQuery(to: any): any {
  const { row, ...rest } = to.query || {};
  const want = typeof row === 'string' && row ? row : (!to.params?.id && typeof rest.fix === 'string' && rest.fix ? rest.fix : null);

  if (!want || to.params?.id === want) {
    return true;
  }

  return {
    name:   CONTROLS_ROUTE,
    params: {
      cluster: to.params.cluster, product: PRODUCT, id: want
    },
    query: rest,
  };
}

const routes = [
  {
    name:     `c-cluster-${ PRODUCT }`,
    path:     BASE,
    redirect: (to: any) => ({
      name:   CONTROLS_ROUTE,
      params: { cluster: to.params.cluster, product: PRODUCT },
    }),
    meta,
  },
  {
    name:        CONTROLS_ROUTE,
    // The open control is part of the path; the ledger path is an alias, so old links still land.
    path:        `${ BASE }/${ CONTROLS_PAGE }/:id([A-Za-z0-9-]+)?`,
    alias:       `${ BASE }/${ LEDGER_PAGE }/:id([A-Za-z0-9-]+)?`,
    component:   Controls,
    beforeEnter: legacyQuery,
    meta,
  },
  {
    // The Software Factory page (Changes) waits for its lab data (task C1). Until then its URL
    // lands on Controls rather than on an empty page.
    name:     `c-cluster-${ PRODUCT }-${ FACTORY_PAGE }`,
    path:     `${ BASE }/${ FACTORY_PAGE }`,
    redirect: (to: any) => ({
      name:   CONTROLS_ROUTE,
      params: { cluster: to.params.cluster, product: PRODUCT },
    }),
    meta,
  },
];

export default routes;
