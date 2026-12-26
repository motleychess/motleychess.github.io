// How a run ended: "Fell at seven", with the piece that gave mate or the two kings of a draw.
import { endView, runEndShown, runHome, SAMPLES, type RunEnd } from '../game/run';
import { runCard } from '../game/share';
import { applyTheme } from '../ui/theme';
import { button, buttonRow } from '../ui/controls';
import { dateRow, drawPicture, matePicture, resultFrame } from '../ui/result';
import { shareButton } from '../ui/share-button';
import { sounds } from '../ui/sounds';
import { ignoreRepeatTap } from '../ui/taps';
import type { Screen } from '../router';

export const runEnd: Screen<RunEnd> = {
  sample: () => SAMPLES['run-end'],
  title: (p) => endView(p).lines.join(' '),
  render(p, nav) {
    runEndShown(p); // the run is over: from here the Run tab deals a new one
    const v = endView(p), P = v.style.palette;
    applyTheme(P);
    const share = shareButton(runCard(v, location.href), 'second');
    const frame = resultFrame({
      row: dateRow(v.left, v.right), lines: v.lines, ink: P.ink,
      picture: v.art ? matePicture(v.art.piece, v.art.fill, v.art.king) : drawPicture(...v.draw!),
      note: v.note.map((line) => [line]),
      actions: buttonRow(share.el, button(v.main, 'main', () => { sounds.posterComes(); const to = runHome(); nav.back(to.name, to.params); })),
    });
    frame.classList.add('deal');
    share.prepare(frame);
    return ignoreRepeatTap(frame);
  },
};
