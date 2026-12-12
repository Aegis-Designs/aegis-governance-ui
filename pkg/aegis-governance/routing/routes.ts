import Ledger from '../pages/Ledger.vue';
import { LEDGER_PAGE, PRODUCT } from '../types';

const meta = { product: PRODUCT, pkg: PRODUCT };

// `product` must be a path param. Rancher's getProductFromRoute reads
// route.params.product first and otherwise takes the route name up to the
// first hyphen ("aegis"), and Vue Router 4 drops params that are not in the
// path. So a plain URL (the dashboard card's link, a reload, a bookmark) hit
// "Product aegis not found". The regex pins the segment to the one literal.
const PRODUCT_SEGMENT = `:product(${ PRODUCT })`;

const routes = [
  {
    name:     `c-cluster-${ PRODUCT }`,
    path:     `/c/:cluster/${ PRODUCT_SEGMENT }`,
    redirect: (to: any) => ({
      name:   `c-cluster-${ PRODUCT }-${ LEDGER_PAGE }`,
      params: { ...to.params, product: PRODUCT },
    }),
    meta,
  },
  {
    name:      `c-cluster-${ PRODUCT }-${ LEDGER_PAGE }`,
    path:      `/c/:cluster/${ PRODUCT_SEGMENT }/${ LEDGER_PAGE }`,
    component: Ledger,
    meta,
  },
];

export default routes;
