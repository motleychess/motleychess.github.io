import './style.css';
import { fontsReady } from './fonts';
import { createRouter, register } from './router';
import { isSunday, today } from './game/daily';
import { dailyPoster } from './screens/daily-poster';
import { sundayPoster } from './screens/sunday-poster';

register('daily-poster', dailyPoster);
register('sunday-poster', sundayPoster);

// The app opens straight on today's Daily poster.
const home = () => {
  const day = today();
  return { name: isSunday(day) ? 'sunday-poster' : 'daily-poster', params: { day, home: true } };
};

const router = createRouter(document.querySelector<HTMLElement>('#app')!, home);
fontsReady().then(() => router.start());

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
