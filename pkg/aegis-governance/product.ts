/**
 * Cluster-level product "AI Governance" inside Cluster Explorer, using the legacy
 * DSL the way Kubewarden does (`inStore: 'cluster'`). The experimental 2.15
 * product-registration API is not used.
 *
 * One page in 0.5.0: Controls. The Software Factory page (Changes) is hidden
 * until the lab carries its change map (task C1); its route redirects here.
 *
 * Local only (D-79): the control map describes the `local` cluster, so the
 * product shows only there. `ifGetter` names a root getter the shell's
 * activeProducts reads (shell 3.0.12 store/type-map.js); ours is the `aegis`
 * store's onLocalCluster. A typed URL on another cluster still loads the page,
 * which then says to open it from `local`.
 */
import { CONTROLS_PAGE, PRODUCT, STORE } from './types';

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
    labelKey:   'aegis.nav.controls',
    name:       CONTROLS_PAGE,
    namespaced: false,
    weight:     100,
    route:      {
      name:   `c-cluster-${ PRODUCT }-${ CONTROLS_PAGE }`,
      params: { product: PRODUCT },
    },
    overview: true,
  });

  basicType([CONTROLS_PAGE]);
}
