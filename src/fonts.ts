import './fonts.css';

// Posters are measured in Anton, so nothing is drawn until both faces are in.
// If a font cannot load (offline first visit, blocked), carry on after a short wait rather than show nothing.
export function fontsReady(wait = 3000): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return Promise.resolve();
  const all = Promise.all([
    document.fonts.load('400 100px Anton', 'Six knights'),
    document.fonts.load('600 17px Archivo', 'Daily'),
    document.fonts.load('800 19px Archivo', 'Solve it'),
  ]).then(() => undefined, () => undefined);
  return Promise.race([all, new Promise<void>((r) => setTimeout(r, wait))]);
}
