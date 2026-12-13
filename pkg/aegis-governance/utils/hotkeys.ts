/**
 * The Controls page's keys (0.5.0), and nothing more: "/" focuses the filter,
 * "j" and "k" move, Enter opens, Esc closes. These are the keys Rancher's own
 * lists already use (SortableTable binds "/", "j" and "k"), so nobody has to
 * learn a new set.
 *
 * Cmd+K and Ctrl+K belong to Rancher's resource search (shell Header.vue), so
 * any key with a modifier is left alone: never handled and never
 * preventDefault-ed. Keys stand down while someone types, and while a dialog
 * that is not this page's own peek is open (Rancher's search, a modal).
 *
 * The pattern follows the OpenRouter console's keys.tsx; no code is copied.
 */

export type KeyAction = 'filter' | 'next' | 'prev' | 'open' | 'close';

/** True while the event comes from something you type into, or carries a modifier. */
export function typing(e: KeyboardEvent): boolean {
  if (e.metaKey || e.ctrlKey || e.altKey) {
    return true;
  }
  const t = e.target as HTMLElement | null;

  if (!t || typeof t !== 'object' || !('tagName' in t)) {
    return false;
  }

  return !!t.isContentEditable || t.getAttribute?.('contenteditable') === 'true' || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName);
}

/** True when a dialog other than this page's own peek is open. */
export function otherDialogOpen(doc: Document | undefined = typeof document !== 'undefined' ? document : undefined): boolean {
  if (!doc) {
    return false;
  }

  return Array.from(doc.querySelectorAll('[role="dialog"][aria-modal="true"], dialog[open]'))
    .some((el) => !(el as HTMLElement).closest('[data-ag-peek]'));
}

const MAP: Record<string, KeyAction> = {
  '/': 'filter', j: 'next', k: 'prev', Enter: 'open', Escape: 'close'
};

/**
 * What a key press means on this page, or null to leave it alone. Esc still
 * works from the filter box (it blurs it); every other key stands down there.
 */
export function keyAction(e: KeyboardEvent, doc?: Document): KeyAction | null {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) {
    return null;
  }
  const action = MAP[e.key];

  if (!action || otherDialogOpen(doc)) {
    return null;
  }
  if (typing(e)) {
    return action === 'close' ? 'close' : null;
  }

  return action;
}

/**
 * Listen on window for the page's keys. Returns the function that stops
 * listening, which the page calls on unmount.
 */
export function listenKeys(handler: (action: KeyAction, e: KeyboardEvent) => void, target: Window | undefined = typeof window !== 'undefined' ? window : undefined): () => void {
  if (!target) {
    return () => undefined;
  }
  const onKey = (e: KeyboardEvent) => {
    const action = keyAction(e);

    if (action) {
      handler(action, e);
    }
  };

  target.addEventListener('keydown', onKey);

  return () => target.removeEventListener('keydown', onKey);
}
