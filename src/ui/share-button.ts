// The Share button on results: the phone's share sheet with the picture, or the site's own.
import type { ShareCard } from '../game/share';
import { button } from './controls';
import { shareImage } from './share-image';
import { openShareSheet } from './share-sheet';

const canSend = (files: File[]) => {
  try { return typeof navigator.share === 'function' && !!navigator.canShare?.({ files }); } catch { return false; }
};

export interface ShareButton {
  el: HTMLButtonElement;
  prepare(screen: HTMLElement): void; // call once, with the screen the button is on
}

export function shareButton(card: ShareCard, kind: 'main' | 'second' = 'main'): ShareButton {
  let image: Promise<Blob | null> | null = null, ready: Blob | null = null, screen: HTMLElement | null = null, busy = false;
  const get = () => (image ??= shareImage(card).then((b) => (ready = b)));

  const el = button('Share', kind, async () => {
    if (busy || !screen) return;
    const own = () => openShareSheet(screen!, { title: 'Share your poster', card, image: get(), from: el, cover: screen!.querySelector<SVGGraphicsElement>('.headline') });
    if (!canSend([new File([''], card.file, { type: 'image/png' })])) { own(); return; }
    busy = true;
    try {
      // iOS opens its sheet only straight from the tap, so the picture should be ready by now. If not, wait for it.
      const blob = ready ?? (await get());
      if (!screen.isConnected) return;
      const files = blob && [new File([blob], card.file, { type: 'image/png' })];
      if (!files || !canSend(files)) { own(); return; }
      await navigator.share({ files, text: `${card.text} ${card.url}` });
    } catch (e) {
      // AbortError: closed by the player. Anything else, such as a tap that is too old by now: our own sheet.
      if ((e as Error)?.name !== 'AbortError' && screen.isConnected) own();
    } finally {
      busy = false;
    }
  });

  return {
    el,
    prepare(on) {
      screen = on;
      const timer = setTimeout(get, 250); // after the result itself is on screen
      on.addEventListener('leave', () => clearTimeout(timer));
    },
  };
}
