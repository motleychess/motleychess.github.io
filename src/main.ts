import './style.css';
import { fontsReady } from './fonts';
import { failLoading, finishLoading } from './loading';
import { startOffline } from './offline';
import { createRouter, register } from './router';
import { homeRoute } from './ui/home';
import { sounds } from './ui/sounds';
import { dailyPoster } from './screens/daily-poster';
import { sundayPoster } from './screens/sunday-poster';
import { sundayRules } from './screens/sunday-rules';
import { sundayHunt } from './screens/sunday-hunt';
import { sundayFound } from './screens/sunday-found';
import { dailyBoard } from './screens/daily-board';
import { dailyShown, dailySolved } from './screens/daily-solved';
import { beatArmed, beatPoster } from './screens/beat-poster';
import { beatBoard, dareRing } from './screens/beat-board';
import { beatResult, dareBroken } from './screens/beat-result';
import { runPoster } from './screens/run-poster';
import { runPick } from './screens/run-pick';
import { runBoard } from './screens/run-board';
import { runEnd } from './screens/run-end';
import { help } from './screens/help';
import { wall } from './screens/wall';

register('daily-poster', dailyPoster);
for (const name of ['sunday-poster', 'sunday-back'] as const) register(name, sundayPoster(name));
register('sunday-rules', sundayRules);
for (const name of ['sunday-start', 'sunday-open', 'sunday-pick', 'sunday-place', 'sunday-woke', 'sunday-all', 'sunday-wrong'] as const) register(name, sundayHunt(name));
for (const name of ['sunday-found', 'sunday-over-par'] as const) register(name, sundayFound(name));
for (const name of ['daily-board', 'daily-selected', 'daily-wrong', 'daily-finish', 'daily-help', 'daily-show'] as const) register(name, dailyBoard(name));
register('daily-solved', dailySolved);
register('daily-shown', dailyShown); // Step 11, for review: no picture in design/screens/
for (const name of ['beat-poster', 'dare-open'] as const) register(name, beatPoster(name));
for (const name of ['beat-board', 'beat-check'] as const) register(name, beatBoard(name));
// Step 11 samples for review, with no picture in design/screens/: two taps to end a game in progress.
register('beat-armed', beatArmed('beat-poster'));
register('dare-armed', beatArmed('dare-open'));
register('dare-ring', dareRing);
for (const name of ['beat-won', 'beat-dare', 'beat-lost', 'beat-draw', 'dare-won', 'dare-even', 'dare-lost'] as const) register(name, beatResult(name));
register('dare-broken', dareBroken);
for (const name of ['run-start', 'run-round'] as const) register(name, runPoster(name));
register('run-pick', runPick);
register('run-board', runBoard);
register('run-end', runEnd);
register('help', help);
register('wall', wall);

sounds.listen();

// The app opens straight on today's poster.
const router = createRouter(document.querySelector<HTMLElement>('#app')!, homeRoute);
fontsReady().then(() => { router.start(); return finishLoading(); }).catch((e) => { failLoading(); throw e; });

// The day changes at local midnight, also in a tab left open or brought back later.
const refresh = () => router.refreshHome();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
window.addEventListener('focus', refresh);
window.addEventListener('pageshow', refresh);
function atMidnight() {
  const now = new Date(), next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
  setTimeout(() => { refresh(); atMidnight(); }, Math.min(next.getTime() - now.getTime(), 36e5));
}
atMidnight();

startOffline();
