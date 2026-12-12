/**
 * The two side effects the "Fix this" brief has, both inside the browser:
 * putting text on the clipboard, and opening Liz (the Rancher AI Assistant,
 * rancher-ai-ui) with the row as context. Neither calls the network or writes
 * to the cluster.
 */
import { Brief, lizContext, lizQuestion } from './remedy';

/** Copy text; true when the browser took it. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);

      return true;
    }
  } catch (e) {
    // Fall through to the textarea path: the async clipboard can be refused without focus.
  }
  try {
    const ta = document.createElement('textarea');

    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');

    document.body.removeChild(ta);

    return ok;
  } catch (e) {
    return false;
  }
}

/* rancher-ai-ui 1.1.1 names, read from its source at tag rancher-ai-ui-1.1.1
   (pkg/rancher-ai-ui/product.ts, store/input.ts, handlers/chat.ts). */
const LIZ = 'rancher-ai-ui';
const LIZ_INPUT = `${ LIZ }/input/text`;

/** Liz is installed when its input store is registered. */
export function lizAvailable(store: any): boolean {
  return !!store?.getters && LIZ_INPUT in store.getters;
}

export type LizResult = { opened: boolean; copied: boolean; contextId: string | null };

/**
 * Open Liz with this row.
 *
 * Context goes through the shell's own `ui-context` store, the channel Rancher
 * 2.15 gives extensions for AI context (Liz reads `ui-context/all`). The question
 * is put in Liz's input box through her `input/text` mutation, and the panel is
 * opened with the same window-manager calls her header button makes.
 *
 * UNVERIFIED beyond rancher-ai-ui 1.1.1: the input store and the panel's
 * window-manager entry are Liz internals, not an extension API. If her input
 * store is missing, the question is copied instead and the panel is not opened.
 */
export async function askLiz(store: any, b: Brief): Promise<LizResult> {
  let contextId: string | null = null;

  try {
    contextId = await store.dispatch('ui-context/add', lizContext(b));
  } catch (e) {
    contextId = null;
  }
  if (!lizAvailable(store)) {
    return {
      opened: false, copied: await copyText(lizQuestion(b)), contextId
    };
  }
  store.commit(LIZ_INPUT, lizQuestion(b));
  const open = !!store.state?.wm?.tabs?.find((t: { id: string }) => t.id === LIZ);

  if (!open) {
    (store.getters['wm/tabs'] || []).filter((t: { id: string }) => t.id !== LIZ).forEach((t: { id: string }) => {
      store.commit('wm/switchTab', { tabId: t.id, targetPosition: 'bottom' });
    });
    store.commit('wm/setPanelWidth', { position: 'right', width: Math.round(window.innerWidth / 3) });
    await store.dispatch('wm/open', {
      id:          LIZ,
      extensionId: LIZ,
      label:       'Chat',
      component:   'ChatComponent',
      position:    'right',
      layouts:     ['default', 'home', 'plain'],
      showHeader:  false,
    }, { root: true });
    store.commit('wm/setLockedPositions', ['right', 'left', 'bottom']);
  }

  return {
    opened: true, copied: false, contextId
  };
}

/** Drop the row's context from Liz when the brief closes. */
export function dropLizContext(store: any, contextId: string | null): void {
  if (contextId) {
    store.dispatch('ui-context/remove', contextId).catch(() => undefined);
  }
}
