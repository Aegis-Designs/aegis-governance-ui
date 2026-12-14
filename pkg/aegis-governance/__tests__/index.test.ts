import { IPlugin } from '@shell/core/types';
import extension from '../index';
import packageJson from '../package.json';
import { COLUMN_TYPES, FORMATTER, TYPES } from '../types';

/**
 * Stands in for the dashboard's extension manager. Any method index.ts calls is
 * answered with a jest mock the first time it is read.
 */
const mockPlugin = (): IPlugin => {
  const mocks: Record<string | symbol, unknown> = {};

  return new Proxy({} as Record<string | symbol, unknown>, {
    get(target, prop) {
      if (prop in target) {
        return target[prop];
      }
      mocks[prop] = mocks[prop] || jest.fn();

      return mocks[prop];
    }
  }) as unknown as IPlugin;
};

describe('extension entry point', () => {
  const plugin = mockPlugin();

  extension(plugin);

  it('exposes the package.json metadata', () => {
    expect(plugin.metadata).toStrictEqual(packageJson);
  });

  it('declares the annotations Rancher checks before loading', () => {
    expect(packageJson.rancher.annotations['catalog.cattle.io/ui-extensions-version']).toBe('>= 3.0.0 < 4.0.0');
    expect(packageJson.rancher.annotations).not.toHaveProperty('catalog.cattle.io/prime-only');
  });

  // 0.5.2: no company name in anything the page shows. Ids, routes and file names may keep it.
  it('shows no company name: display name, nav labels and page copy', () => {
    const fs = require('fs');
    const path = require('path');
    const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

    expect(packageJson.rancher.annotations['catalog.cattle.io/display-name']).toBe('AI Governance');
    expect(read('l10n/en-us.yaml')).not.toMatch(/Aegis/);
    expect(read('utils/copy.ts')).not.toMatch(/Aegis/);
    expect(fs.readFileSync(path.join(__dirname, '../../../deploy/uiplugin.yaml.tmpl'), 'utf8')).toMatch(/display-name: AI Governance$/m);
  });

  it('adds the column to the three policy lists on the local cluster only', () => {
    expect(COLUMN_TYPES).toEqual([TYPES.CAP, TYPES.CAPG, TYPES.AGPOL]);
    expect(plugin.addTableColumn).toHaveBeenCalledWith('resource-list', { resource: COLUMN_TYPES, cluster: ['local'] }, expect.objectContaining({ formatter: FORMATTER, label: 'In force' }));
  });

  it('adds the hidden prefetch panel on the same lists, local cluster only', () => {
    expect(plugin.addPanel).toHaveBeenCalledWith('resource-list', { resource: COLUMN_TYPES, cluster: ['local'] }, expect.objectContaining({ component: expect.any(Function) }));
  });

  it('registers the aegis store, the product, the routes and the local dashboard card', () => {
    expect(plugin.addDashboardStore).toHaveBeenCalledWith('aegis', expect.any(Object), { namespace: 'aegis' });
    expect(plugin.addProduct).toHaveBeenCalledTimes(1);
    expect(plugin.addRoutes).toHaveBeenCalledTimes(1);
    expect(plugin.addCard).toHaveBeenCalledWith('cluster-dashboard-card', { cluster: ['local'] }, expect.objectContaining({ component: expect.any(Function) }));
  });
});

describe('product', () => {
  it('is a cluster-level DSL product', () => {
    const calls: any = {};
    const dsl = new Proxy({}, { get: (_, k: string) => (arg: any) => (calls[k] = calls[k] || []).push(arg) });
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const product = require('../product');

    product.init({ DSL: () => dsl }, {});
    expect(calls.product[0]).toMatchObject({ inStore: 'cluster', inExplorer: true });
    expect(calls.virtualType.map((v: any) => v.route.name)).toEqual(['c-cluster-aegis-governance-controls', 'c-cluster-aegis-governance-factory']);
    expect(calls.virtualType[0].labelKey).toBe('aegis.nav.controls');
    expect(calls.basicType[0]).toEqual(['controls', 'factory']);
  });
});
