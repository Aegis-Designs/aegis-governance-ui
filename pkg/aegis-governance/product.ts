/**
 * Cluster-level product "AI Governance" inside Cluster Explorer, using the legacy
 * DSL the way Kubewarden does (`inStore: 'cluster'`). The experimental 2.15
 * product-registration API is not used.
 *
 * Local only (D-79): the control map and the change map describe the `local`
 * cluster, so the product shows only there. `ifGetter` names a root getter the
 * shell's activeProducts reads (shell 3.0.12 store/type-map.js); ours is the
 * `aegis` store's onLocalCluster. A typed URL on another cluster still loads
 * the page, which then says to open it from `local`.
 */
import { FACTORY_PAGE, LEDGER_PAGE, PRODUCT, STORE } from './types';

export const LOCAL_ONLY_GETTER = `${ STORE }/onLocalCluster`;

export function init($plugin: any, store: any) {
  const { product, virtualType, basicType } = $plugin.DSL(store, PRODUCT);

  product({
    inStore:             'cluster',
    inExplorer:          true,
    icon:                'lock',
    removable:           false,
    showNamespaceFilter: false,
    weight:              90,
    ifGetter:            LOCAL_ONLY_GETTER,
  });

  virtualType({
    labelKey:   'aegis.nav.ledger',
    name:       LEDGER_PAGE,
    namespaced: false,
    weight:     100,
    route:      {
      name:   `c-cluster-${ PRODUCT }-${ LEDGER_PAGE }`,
      params: { product: PRODUCT },
    },
    overview: true,
  });

  virtualType({
    labelKey:   'aegis.nav.factory',
    name:       FACTORY_PAGE,
    namespaced: false,
    weight:     90,
    route:      {
      name:   `c-cluster-${ PRODUCT }-${ FACTORY_PAGE }`,
      params: { product: PRODUCT },
    },
  });

  basicType([LEDGER_PAGE, FACTORY_PAGE]);
}
