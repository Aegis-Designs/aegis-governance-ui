import {
  agentgatewayChip, clusterScanChip, deriveChip, gitRepoChip, k3kClusterChip, aiWorkloadChip, kubewardenChip, rowTone, worst
} from '../utils/chip';
import { KObj, TYPES } from '../types';

const T = (type: string, status = 'True') => ({ type, status });

function cap(mode: string | undefined, status: any): KObj {
  return {
    metadata: { name: 'p', generation: 2 }, spec: mode ? { mode } : {}, status
  };
}

describe('kubewarden chip', () => {
  const healthy = {
    mode: 'protect', policyStatus: 'active', conditions: [T('PolicyActive'), T('PolicyUniquelyReachable')]
  };

  it('is green only for protect with both conditions True and the applied mode matching', () => {
    const c = kubewardenChip(cap('protect', healthy));

    expect(c.tone).toBe('ok');
    expect(c.text).toBe('protect · reachable');
  });

  it('is blue for monitor that is reachable', () => {
    expect(kubewardenChip(cap('monitor', { ...healthy, mode: 'monitor' })).tone).toBe('info');
  });

  it('is amber while the applied mode differs from spec', () => {
    const c = kubewardenChip(cap('protect', { ...healthy, mode: 'monitor' }));

    expect(c.tone).toBe('warn');
    expect(c.text).toBe('protect set, monitor applied');
  });

  it('is red when PolicyUniquelyReachable is False', () => {
    const c = kubewardenChip(cap('protect', { ...healthy, conditions: [T('PolicyActive'), T('PolicyUniquelyReachable', 'False')] }));

    expect(c.tone).toBe('error');
    expect(c.text).toBe('protect · not reachable');
  });

  it('is red when PolicyActive is False', () => {
    expect(kubewardenChip(cap('protect', { ...healthy, conditions: [T('PolicyActive', 'False'), T('PolicyUniquelyReachable')] })).tone).toBe('error');
  });

  it.each([
    ['no status at all', undefined],
    ['no conditions', { mode: 'protect' }],
    ['Unknown condition', { mode: 'protect', conditions: [T('PolicyActive', 'Unknown'), T('PolicyUniquelyReachable')] }],
    ['one condition missing', { mode: 'protect', conditions: [T('PolicyActive')] }],
    ['conditions True but no applied mode', { conditions: [T('PolicyActive'), T('PolicyUniquelyReachable')] }],
  ])('is grey, never green, with %s', (_, status) => {
    const c = kubewardenChip(cap('protect', status));

    expect(c.tone).toBe('none');
    expect(c.missing).toBe('status');
  });
});

describe('agentgateway chip (status.ancestors[].conditions)', () => {
  const anc = (conds: any[]) => ({
    ancestorRef: {
      kind: 'Gateway', name: 'gw', namespace: 'ns'
    },
    conditions: conds
  });
  const pol = (ancestors: any[] | undefined, generation = 4): KObj => ({
    metadata: { name: 'x', generation }, spec: {}, status: ancestors ? { ancestors } : undefined
  });
  const c = (type: string, status: string, observedGeneration = 4) => ({
    type, status, observedGeneration
  });

  it('is green with Accepted and Attached True on every ancestor', () => {
    const chip = agentgatewayChip(pol([anc([c('Accepted', 'True'), c('Attached', 'True')])]));

    expect(chip.tone).toBe('ok');
    expect(chip.text).toBe('Accepted · Attached');
  });

  it('ignores a top-level status.conditions (that is not where agentgateway writes)', () => {
    const obj: KObj = { metadata: { name: 'x', generation: 1 }, status: { conditions: [T('Accepted'), T('Attached')] } };

    expect(agentgatewayChip(obj).tone).toBe('none');
  });

  it('is grey with no ancestors', () => {
    expect(agentgatewayChip(pol(undefined)).tone).toBe('none');
    expect(agentgatewayChip(pol([])).tone).toBe('none');
  });

  it('is grey when a condition is missing', () => {
    expect(agentgatewayChip(pol([anc([c('Accepted', 'True')])])).tone).toBe('none');
  });

  it('is red when Accepted is False on any ancestor', () => {
    const chip = agentgatewayChip(pol([anc([c('Accepted', 'True'), c('Attached', 'True')]), anc([c('Accepted', 'False'), c('Attached', 'True')])]));

    expect(chip.tone).toBe('error');
    expect(chip.text).toBe('not Accepted');
  });

  it('is red when Attached is False', () => {
    const chip = agentgatewayChip(pol([anc([c('Accepted', 'True'), c('Attached', 'False')])]));

    expect(chip.tone).toBe('error');
    expect(chip.text).toBe('not Attached');
  });

  it('is amber when the conditions describe an older generation', () => {
    const chip = agentgatewayChip(pol([anc([c('Accepted', 'True', 3), c('Attached', 'True', 3)])], 4));

    expect(chip.tone).toBe('warn');
    expect(chip.text).toBe('status behind spec');
  });

  it('a red ancestor is not hidden by a later grey one', () => {
    expect(agentgatewayChip(pol([anc([c('Accepted', 'False'), c('Attached', 'True')]), anc([])])).tone).toBe('error');
  });
});

describe('other chips', () => {
  it('NeuVector and VirtualClusterPolicy objects read "declared", never green', () => {
    for (const type of [TYPES.NV_RULE, TYPES.NV_CLUSTER, TYPES.NV_DLP, TYPES.NV_WAF, TYPES.NV_GROUP, TYPES.K3K_VCP]) {
      const chip = deriveChip(type, { metadata: { name: 'n' }, spec: { target: { policymode: 'Protect' } } });

      expect(chip.tone).toBe('info');
      expect(chip.text.startsWith('declared')).toBe(true);
    }
  });

  it('k3k Cluster: Ready is green, other phases amber, no phase grey', () => {
    expect(k3kClusterChip({ metadata: { name: 'a' }, status: { phase: 'Ready' } }).tone).toBe('ok');
    expect(k3kClusterChip({ metadata: { name: 'a' }, status: { phase: 'Provisioning' } }).tone).toBe('warn');
    expect(k3kClusterChip({ metadata: { name: 'a' } }).tone).toBe('none');
  });

  it('AIWorkload: Running is green with its version', () => {
    const chip = aiWorkloadChip({ metadata: { name: 'w' }, status: { phase: 'Running', deployedSource: { version: '1.3.0' } } });

    expect(chip.tone).toBe('ok');
    expect(chip.text).toBe('Running 1.3.0');
    expect(aiWorkloadChip({ metadata: { name: 'w' } }).tone).toBe('none');
  });

  it('ClusterScan is blue at 0 fail, red on any fail, grey with no summary', () => {
    expect(clusterScanChip({
      metadata: { name: 's' },
      status:   {
        summary: {
          fail: 0, warn: 43, pass: 83
        }
      }
    }).tone).toBe('info');
    expect(clusterScanChip({ metadata: { name: 's' }, status: { summary: { fail: 2 } } }).tone).toBe('error');
    expect(clusterScanChip({ metadata: { name: 's' } }).tone).toBe('none');
  });

  it('GitRepo needs both a commit and a Ready condition', () => {
    expect(gitRepoChip({ metadata: { name: 'g' }, status: { commit: 'a'.repeat(40), conditions: [T('Ready')] } }).text).toBe('Ready @aaaaaaa');
    expect(gitRepoChip({ metadata: { name: 'g' }, status: { commit: 'a'.repeat(40), conditions: [T('Ready', 'False')] } }).tone).toBe('warn');
    expect(gitRepoChip({ metadata: { name: 'g' }, status: { conditions: [T('Ready')] } }).tone).toBe('none');
  });
});

describe('missing data is grey', () => {
  const healthy: KObj = {
    metadata: { name: 'p' }, spec: { mode: 'protect' }, status: { mode: 'protect', conditions: [T('PolicyActive'), T('PolicyUniquelyReachable')] }
  };

  it('a missing type is grey even when an object is passed', () => {
    expect(deriveChip(TYPES.CAP, healthy, 'missing')).toMatchObject({
      tone: 'none', missing: 'type', text: 'type not found'
    });
    expect(deriveChip(TYPES.CAP, healthy, 'error')).toMatchObject({ tone: 'none', missing: 'type' });
  });

  it('a missing object is grey', () => {
    expect(deriveChip(TYPES.CAP, undefined, 'ready')).toMatchObject({
      tone: 'none', missing: 'object', text: 'not found'
    });
  });

  it('an unknown type is grey', () => {
    expect(deriveChip('example.com.thing', healthy, 'ready').tone).toBe('none');
  });
});

describe('row tone', () => {
  const chip = (tone: any) => ({
    tone, text: '', facts: []
  });

  it('is grey for a row with no objects or no cluster control', () => {
    expect(rowTone([])).toBe('none');
    expect(rowTone([chip('ok')], true)).toBe('none');
  });

  it('is grey when any object is missing, even next to green ones', () => {
    expect(rowTone([chip('ok'), chip('ok'), chip('none')])).toBe('none');
  });

  it('takes red over amber, amber over green', () => {
    expect(rowTone([chip('ok'), chip('warn'), chip('error')])).toBe('error');
    expect(rowTone([chip('ok'), chip('warn')])).toBe('warn');
  });

  it('green plus declared reads green; declared only reads blue', () => {
    expect(rowTone([chip('ok'), chip('info')])).toBe('ok');
    expect(rowTone([chip('info'), chip('info')])).toBe('info');
  });

  it('worst() ranks grey highest', () => {
    expect(worst(['ok', 'error', 'none'])).toBe('none');
  });
});
