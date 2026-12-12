/**
 * Parse what a tenant was promised, from the live AgentgatewayPolicy spec. These
 * are declared limits only. What is left of a budget lives in proxy memory and
 * is never shown.
 *
 * Shapes (docs/object-shapes.md):
 *   spec.traffic.rateLimit.conditional[] = {condition?, policy.local[]}
 *   local[] = {key, requests, burst?, unit: Minutes} | {key, tokens, unit: Hours}
 *   spec.backend.ai.promptGuard.request[] = {response{headers, statusCode, message}, regex{action, builtins?}}
 */

export interface BudgetRow {
  tenant: string;
  condition?: string;
  requestsPerMinute?: number;
  burst?: number;
  tokensPerHour?: number;
}

const TENANT_RE = /^\s*apiKey\.tenant\s*==\s*"([^"]+)"\s*$/;

function perMinute(n: number, unit?: string): number | undefined {
  if (unit === 'Minutes') {
    return n;
  }
  if (unit === 'Seconds') {
    return n * 60;
  }
  if (unit === 'Hours') {
    return n / 60;
  }

  return undefined;
}

function perHour(n: number, unit?: string): number | undefined {
  if (unit === 'Hours') {
    return n;
  }
  if (unit === 'Minutes') {
    return n * 60;
  }
  if (unit === 'Seconds') {
    return n * 3600;
  }

  return undefined;
}

export function parseBudgets(spec: any): BudgetRow[] {
  const conditional: any[] = spec?.traffic?.rateLimit?.conditional;

  if (!Array.isArray(conditional)) {
    return [];
  }

  return conditional.map((c) => {
    const m = typeof c?.condition === 'string' ? c.condition.match(TENANT_RE) : null;
    const row: BudgetRow = { tenant: m ? m[1] : '', condition: c?.condition };

    for (const l of c?.policy?.local || []) {
      if (typeof l?.requests === 'number') {
        row.requestsPerMinute = perMinute(l.requests, l.unit);
        if (typeof l.burst === 'number') {
          row.burst = l.burst;
        }
      }
      if (typeof l?.tokens === 'number') {
        row.tokensPerHour = perHour(l.tokens, l.unit);
      }
    }

    return row;
  });
}

export interface GuardRow {
  guard: string;
  action: string;
  statusCode?: number;
  builtins: string[];
  patterns: number;
}

export function parseGuards(spec: any, phase: 'request' | 'response' = 'request'): GuardRow[] {
  const list: any[] = spec?.backend?.ai?.promptGuard?.[phase];

  if (!Array.isArray(list)) {
    return [];
  }

  return list.map((g) => {
    const header = (g?.response?.headers || []).find((h: any) => h?.name === 'x-guardrail');

    return {
      guard:      header?.value || '',
      action:     g?.regex?.action || '',
      statusCode: g?.response?.statusCode,
      builtins:   Array.isArray(g?.regex?.builtins) ? g.regex.builtins.map(String) : [],
      patterns:   Array.isArray(g?.regex?.matches) ? g.regex.matches.length : 0,
    };
  });
}
