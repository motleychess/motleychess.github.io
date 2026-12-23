// Calls `check` when another tab saves, or when this one is looked at again, for as long as the screen is shown.
export function onLookAgain(screen: HTMLElement, check: () => void) {
  const run = () => { if (screen.isConnected && document.visibilityState !== 'hidden') check(); };
  window.addEventListener('storage', run);
  document.addEventListener('visibilitychange', run);
  screen.addEventListener('leave', () => {
    window.removeEventListener('storage', run);
    document.removeEventListener('visibilitychange', run);
  });
}
