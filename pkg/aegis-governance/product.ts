/**
 * Cluster-level product "AI Governance" inside Cluster Explorer, using the legacy
 * DSL the way Kubewarden does (`inStore: 'cluster'`). The experimental 2.15
 * product-registration API is not used.
 */
import { LEDGER_PAGE, PRODUCT } from './types';

export function init($plugin: any, store: any) {
  const { product, virtualType, basicType } = $plugin.DSL(store, PRODUCT);

  product({
    inStore:             'cluster',
    inExplorer:          true,
    icon:                'lock',
    removable:           false,
    showNamespaceFilter: false,
    weight:              90,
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

  basicType([LEDGER_PAGE]);
}
