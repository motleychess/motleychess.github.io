// "Dare a friend": an optional name, then the link, copied or handed to the phone's share sheet. The name is not kept.
import { dareMessage, sheetView, shortName, type Deal } from '../game/beat';
import { button, buttonRow } from './controls';
import { h } from './dom';
import { copyLink, openSheet, type Sheet } from './sheet';

export interface DareSheetOpts {
  deal: Deal;
  moves: number;
  from: HTMLElement;
  cover: SVGGraphicsElement | null;
  sample?: string; // the name in the picture, which shows both buttons in every browser
}

export function openDareSheet(screen: HTMLElement, { deal, moves, from, cover, sample }: DareSheetOpts) {
  const view = sheetView(moves);
  const canSend = typeof navigator.share === 'function' || sample !== undefined;
  const name = h('input', {
    type: 'text', id: 'dare-name', class: 'sheet-field', value: sample, autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', enterkeyhint: canSend ? 'send' : 'done',
    // While the keyboard is still composing a word, it is left alone.
    oninput: (e) => { if (!(e as InputEvent).isComposing) shorten(); copy.reset(); },
    oncompositionend: () => shorten(),
    onkeydown: (e) => {
      const { key, repeat, isComposing } = e as KeyboardEvent;
      if (key !== 'Enter' || isComposing) return;
      e.preventDefault();
      if (!repeat) main.click();
    },
  });
  const shorten = () => {
    const short = shortName(name.value), at = name.selectionStart ?? short.length;
    if (short === name.value) return;
    name.value = short;
    name.setSelectionRange(at, at);
  };
  const message = () => dareMessage({ deal, moves, name: name.value, href: location.href });
  const copy = copyLink(canSend ? 'second' : 'main', message, () => sheet);

  let busy = false;
  const send = button('Send dare', 'main', async () => {
    if (busy) return;
    busy = true;
    // Straight from the tap: iOS opens its sheet only then.
    try { await navigator.share(message()); } catch (e) {
      // AbortError: closed by the player.
      if ((e as Error)?.name !== 'AbortError' && sheet.isOpen()) await copy.copy();
    } finally { busy = false; }
  });
  const main = canSend ? send : copy.el;

  const sheet: Sheet = openSheet(screen, {
    title: view.title, from, cover, below: 6, // as in beat-dare.png
    body: [h('p', { class: 'sheet-note' }, view.note), h('label', { class: 'sheet-label', for: 'dare-name' }, 'Your name (optional)'), name, copy.refused],
    actions: canSend ? buttonRow(copy.el, send) : buttonRow(copy.el),
  });
}
