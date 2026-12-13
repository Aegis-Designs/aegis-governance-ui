/**
 * The page's keys (utils/hotkeys.ts): "/", j, k, Enter and Esc only. Keys
 * stand down while typing and while another dialog is open, and nothing ever
 * takes Cmd+K or Ctrl+K from Rancher's own search.
 */
import { keyAction, listenKeys, otherDialogOpen, typing } from '../utils/hotkeys';
import { flush, key, mountControls } from './harness';

function ev(k: string, target: any = document.body, init: Record<string, any> = {}): KeyboardEvent {
  const e = new KeyboardEvent('keydown', {
    key: k, cancelable: true, ...init
  });

  Object.defineProperty(e, 'target', { value: target });

  return e;
}

describe('typing()', () => {
  it('is true for input, textarea, select and contenteditable', () => {
    const input = document.createElement('input');
    const area = document.createElement('textarea');
    const select = document.createElement('select');
    const div = document.createElement('div');

    div.setAttribute('contenteditable', 'true');
    [input, area, select, div].forEach((t) => expect(typing(ev('j', t))).toBe(true));
    expect(typing(ev('j', document.body))).toBe(false);
  });

  it('counts any modifier as typing, so a shortcut is never taken', () => {
    expect(typing(ev('k', document.body, { metaKey: true }))).toBe(true);
    expect(typing(ev('k', document.body, { ctrlKey: true }))).toBe(true);
  });
});

describe('keyAction()', () => {
  it('maps only the five keys', () => {
    expect(['/', 'j', 'k', 'Enter', 'Escape', 'n', 'w', 'x', 'ArrowDown'].map((k) => keyAction(ev(k)))).toEqual(['filter', 'next', 'prev', 'open', 'close', null, null, null, null]);
  });

  it('leaves meta+k and ctrl+k alone', () => {
    expect(keyAction(ev('k', document.body, { metaKey: true }))).toBeNull();
    expect(keyAction(ev('k', document.body, { ctrlKey: true }))).toBeNull();
    expect(keyAction(ev('j', document.body, { altKey: true }))).toBeNull();
  });

  it('stands down while typing, except Esc', () => {
    const input = document.createElement('input');

    expect(keyAction(ev('j', input))).toBeNull();
    expect(keyAction(ev('/', input))).toBeNull();
    expect(keyAction(ev('Escape', input))).toBe('close');
  });

  it('stands down while another dialog is open, but not for its own peek', () => {
    const other = document.createElement('div');

    other.setAttribute('role', 'dialog');
    other.setAttribute('aria-modal', 'true');
    document.body.appendChild(other);
    expect(otherDialogOpen()).toBe(true);
    expect(keyAction(ev('j'))).toBeNull();
    other.setAttribute('data-ag-peek', '');
    expect(otherDialogOpen()).toBe(false);
    expect(keyAction(ev('j'))).toBe('next');
    document.body.removeChild(other);
  });
});

describe('listenKeys()', () => {
  it('releases its listener with removeEventListener', () => {
    const add = jest.spyOn(window, 'addEventListener');
    const remove = jest.spyOn(window, 'removeEventListener');
    const handler = jest.fn();
    const stop = listenKeys(handler);
    const fn = add.mock.calls.find((c) => c[0] === 'keydown')![1];

    key('j');
    expect(handler).toHaveBeenCalledWith('next', expect.any(KeyboardEvent));
    stop();
    expect(remove).toHaveBeenCalledWith('keydown', fn);
    key('j');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('never handles or prevents Cmd+K or Ctrl+K', () => {
    const handler = jest.fn();
    const stop = listenKeys(handler);
    const meta = key('k', { metaKey: true });
    const ctrl = key('k', { ctrlKey: true });

    expect(handler).not.toHaveBeenCalled();
    expect(meta.defaultPrevented).toBe(false);
    expect(ctrl.defaultPrevented).toBe(false);
    stop();
  });
});

describe('the page', () => {
  it('lets Cmd+K through to Rancher, and releases its listener on unmount', async() => {
    const remove = jest.spyOn(window, 'removeEventListener');
    const { w, $route } = await mountControls();
    const meta = key('k', { metaKey: true });

    await flush();
    expect(meta.defaultPrevented).toBe(false);
    expect($route.params.id).toBeUndefined();
    w.unmount();
    expect(remove.mock.calls.some((c) => c[0] === 'keydown')).toBe(true);
  });
});
