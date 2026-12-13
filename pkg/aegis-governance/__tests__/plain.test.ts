/**
 * Plain names and meanings (utils/plain.ts). The meaning table is keyed by
 * name, not by OWASP code, because the 2026 list renumbered the 2025 one.
 */
import { codeOf, meaning, MEANINGS, plainName } from '../utils/plain';
import { SAMPLE_CONTROLS } from '../utils/ledger';

describe('plainName', () => {
  it('names every sample row in plain words, code dropped, sentence case', () => {
    expect(SAMPLE_CONTROLS.rows.map((r) => plainName(r.risk))).toEqual([
      'Prompt injection', 'Sensitive information disclosure', 'Excessive agency', 'Supply chain',
      'Data and model poisoning', 'Unbounded consumption', 'Misinformation', 'Hidden context exposure',
      'Vector and embedding weaknesses', 'Improper output handling',
      'Shadow AI', 'Tenant isolation', 'Unsafe privileges and runtime escape', 'Change control and audit',
      'Platform hardening', 'Unapproved AI deployments',
    ]);
  });

  it('drops everything after the first semicolon and keeps capitals such as AI and MCP', () => {
    expect(plainName('**Shadow AI**: workloads calling public LLM APIs; MCP09 Shadow MCP Servers')).toBe('Shadow AI: workloads calling public LLM APIs');
    expect(plainName('LLM01:2026 Prompt Injection; ASI01 Agent Goal Hijack')).toBe('Prompt injection');
    expect(plainName('Platform Hardening (CIS)')).toBe('Platform hardening (CIS)');
  });

  it('handles edge inputs', () => {
    expect(plainName('')).toBe('');
    expect(plainName(undefined as any)).toBe('');
    expect(plainName('LLM05:2026')).toBe('LLM05:2026');
    expect(plainName('  Tenant isolation  ')).toBe('Tenant isolation');
  });

  it('reads the code at the start, or nothing', () => {
    expect(codeOf('LLM04:2026 Supply Chain')).toBe('LLM04:2026');
    expect(codeOf('Shadow AI')).toBe('');
  });
});

describe('meaning', () => {
  it('every OWASP code in the sample map has a meaning', () => {
    const coded = SAMPLE_CONTROLS.rows.filter((r) => codeOf(r.risk));

    expect(coded.length).toBe(10);
    expect(coded.filter((r) => !meaning(r)).map((r) => r.risk)).toEqual([]);
  });

  it('every sample row has a meaning, platform rows included', () => {
    expect(SAMPLE_CONTROLS.rows.filter((r) => !meaning(r)).map((r) => r.id)).toEqual([]);
  });

  it('follows the 2026 names, not the 2025 numbers', () => {
    expect(meaning({ risk: 'LLM03:2026 Excessive Agency' })).toBe(MEANINGS['excessive agency']);
    expect(meaning({ risk: 'LLM04:2026 Supply Chain' })).toBe(MEANINGS['supply chain']);
  });

  it('is empty for a risk the table does not know', () => {
    expect(meaning({ risk: 'Something new' })).toBe('');
  });

  it('says each meaning in one short sentence with no em dash', () => {
    Object.values(MEANINGS).forEach((m) => {
      expect(m).toMatch(/^[A-Z][^.]*\.$/);
      expect(m.length).toBeLessThan(90);
      expect(m).not.toContain('—');
    });
  });
});
