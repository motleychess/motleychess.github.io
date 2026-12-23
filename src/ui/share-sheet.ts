// The site's own share sheet, for browsers that cannot hand a picture to the phone's.
import type { ShareCard } from '../game/share';
import { button, buttonRow } from './controls';
import { h } from './dom';
import { copyLink, openSheet, type Sheet } from './sheet';

export interface ShareSheetOpts {
  title: string;
  card: ShareCard;
  image: Promise<Blob | null>; // null: it could not be made, and copying still works
  from: HTMLElement;
  cover?: SVGGraphicsElement | null;
}

const KEEP = 30_000; // ms: a browser may still be reading the picture just after the sheet closes

// "Motley Chess, 9 January: Second try." Keeps the date together, and the result, so neither is split over two lines.
const tidy = (text: string) => text.replace(/(\d) (?=[A-Z])/, '$1\u00a0').replace(/: (.+)$/, (_, result: string) => ': ' + result.replaceAll(' ', '\u00a0'));

export function openShareSheet(screen: HTMLElement, { title, card, image, from, cover }: ShareSheetOpts) {
  let src = '';
  const copy = copyLink('second', () => card, () => sheet);
  const save = button('Save image', 'main', async () => {
    await image;
    if (src && sheet.isOpen()) h('a', { href: src, download: card.file }).click();
  });
  const picture = h('div', { class: 'sheet-picture' });
  const note = h('p', {}, tidy(card.text));
  const sheet: Sheet = openSheet(screen, {
    title, from, cover,
    body: [h('div', { class: 'sheet-body' }, picture, h('div', { class: 'sheet-text' }, note, copy.refused))],
    actions: buttonRow(copy.el, save),
    end: () => { if (src) setTimeout(() => URL.revokeObjectURL(src), KEEP); },
  });

  image.then((blob) => {
    if (!sheet.isOpen()) return;
    if (!blob) {
      picture.remove();
      save.remove();
      note.append(h('br'), 'The picture could not be made. You can still copy the link.');
      sheet.fit();
      return;
    }
    src = URL.createObjectURL(blob);
    picture.append(h('img', { src, alt: `The poster: ${card.lines.join(' ')}` }));
  });
}
