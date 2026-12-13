import { importTypes } from '@rancher/auto-import';
import { CardLocation, IPlugin, PanelLocation, TableColumnLocation } from '@shell/core/types';
import { aegisStore } from './store/aegis';
import routes from './routing/routes';
import { COPY } from './utils/copy';
import { COLUMN_TYPES, FORMATTER, STORE } from './types';

export default function(plugin: IPlugin): void {
  // Auto-import formatters/ (the AegisInForce column) and l10n/
  importTypes(plugin);

  plugin.metadata = require('./package.json');

  // AI Governance > Controls, a cluster-level product (legacy DSL, inStore: 'cluster')
  plugin.addProduct(require('./product'));
  plugin.addRoutes(routes);

  // The `aegis` store: type load state, spec-hash tracks, session timeline, fixtures
  plugin.addDashboardStore(STORE, aegisStore.specifics, aegisStore.config);

  // Hidden prefetch panel on the three list pages, then the "In force" column.
  // Local only (D-79): the control map describes `local`, so neither reads another cluster.
  plugin.addPanel(PanelLocation.RESOURCE_LIST, { resource: COLUMN_TYPES, cluster: ['local'] }, { component: () => import('./components/PrefetchPanel.vue') });
  plugin.addTableColumn(TableColumnLocation.RESOURCE, { resource: COLUMN_TYPES, cluster: ['local'] }, {
    name:      'aegis-in-force',
    label:     COPY.column.label,
    getValue:  (row: any) => row,
    formatter: FORMATTER,
    sort:      false,
    search:    false,
    weight:    3,
  });

  // The ring and the most pressing line on the local cluster's dashboard
  plugin.addCard(CardLocation.CLUSTER_DASHBOARD_CARD, { cluster: ['local'] }, {
    label:     COPY.card.title,
    component: () => import('./components/DashboardCard.vue'),
  });
}
