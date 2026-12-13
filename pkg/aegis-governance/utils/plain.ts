/**
 * Plain names and plain meanings for the Controls page (0.5.0). A row's risk
 * cell reads "LLM01:2026 Prompt Injection" or "Shadow AI"; the page leads with
 * "Prompt injection" and keeps the code as a muted id on the right.
 *
 * The meaning table is keyed by the plain name, not by the OWASP code: the 2026
 * list renumbered the 2025 one (LLM03:2026 is Excessive Agency, LLM06:2025 was),
 * so a code-keyed table would say the wrong thing. Text here is generic and
 * names nothing in any one lab, because the bundle is public.
 */
import { ControlRow } from '../types';

const CODE = /^(LLM\d{2}:\d{4})\s+/;

/** The OWASP code at the start of a risk cell, or ''. */
export function codeOf(risk: string): string {
  const m = CODE.exec(risk || '');

  return m ? m[1] : '';
}

/** "Prompt Injection" gives "Prompt injection"; words in capitals (AI, CIS, MCP) stay. */
function sentenceCase(text: string): string {
  return text.split(/(\s+)/).map((w, i) => {
    if (i === 0 || /^\s+$/.test(w)) {
      return w;
    }

    return /^[A-Z][a-z]+$/.test(w) ? w.toLowerCase() : w;
  }).join('');
}

/**
 * The plain name of a risk: the OWASP code dropped, everything after the first
 * ";" dropped, then sentence case. Never empty for a non-empty risk.
 */
export function plainName(risk: string): string {
  const head = String(risk || '').replace(CODE, '').split(';')[0].replace(/\*\*/g, '').trim();

  return head ? sentenceCase(head) : String(risk || '').trim();
}

/** One line each: what the risk is, for someone new to it. */
export const MEANINGS: Record<string, string> = {
  'prompt injection':                     'Someone hides instructions in input to make the model misbehave.',
  'sensitive information disclosure':     'Personal or secret data goes into a prompt or comes out in an answer.',
  'excessive agency':                     'A model or agent can do more than its job needs.',
  'supply chain':                         'A model, image or package comes from a source nobody approved.',
  'data and model poisoning':             'Bad data or a changed model skews what the system says.',
  'unbounded consumption':                'Requests or tokens run without a limit and cost or crash the service.',
  misinformation:                         'The model states something false with confidence.',
  'hidden context exposure':              'Keys or hidden instructions leak through prompts or settings.',
  'system prompt leakage':                'Keys or hidden instructions leak through prompts or settings.',
  'vector and embedding weaknesses':      'Stored embeddings leak data or mix one user\'s data into another\'s.',
  'improper output handling':             'Model output is trusted and run or shown without checks.',
  'shadow ai':                            'Workloads call outside AI services that nobody approved.',
  'tenant isolation':                     'One team\'s workloads or data reach another team\'s.',
  'unsafe privileges and runtime escape': 'A workload gets more rights than it needs, or breaks out of its container.',
  'change control and audit':             'Changes land without review, or leave no record of who made them.',
  'platform hardening':                   'The cluster itself drifts from a known secure baseline.',
  'unapproved ai deployments':            'Someone installs an AI app the platform team did not approve.',
};

/** The plain meaning of a row's risk, or '' when the table has none. */
export function meaning(row: Pick<ControlRow, 'risk'>): string {
  return MEANINGS[plainName(row.risk).toLowerCase()] || '';
}
