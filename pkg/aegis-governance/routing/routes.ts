import Ledger from '../pages/Ledger.vue';
import { LEDGER_PAGE, PRODUCT } from '../types';

const meta = { product: PRODUCT, pkg: PRODUCT };

const routes = [
  {
    name:     `c-cluster-${ PRODUCT }`,
    path:     `/c/:cluster/${ PRODUCT }`,
    redirect: (to: any) => ({
      name:   `c-cluster-${ PRODUCT }-${ LEDGER_PAGE }`,
      params: { ...to.params, product: PRODUCT },
    }),
    meta,
  },
  {
    name:      `c-cluster-${ PRODUCT }-${ LEDGER_PAGE }`,
    path:      `/c/:cluster/${ PRODUCT }/${ LEDGER_PAGE }`,
    component: Ledger,
    meta,
  },
];

export default routes;
