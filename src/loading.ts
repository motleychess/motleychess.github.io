// The loading screen itself is in index.html. This is how the game talks to it.
declare global {
  interface Window { motleyLoading: { finish(): Promise<void>; fail(): void } }
}

// Call once, when the first screen is drawn underneath. The loading screen takes that screen's own background (--bg, from
// ui/theme.ts), whichever screen it is. Resolves when it has gone.
export const finishLoading = (): Promise<void> => window.motleyLoading.finish();

// Call when the first screen cannot be drawn. Shows "Try again".
export const failLoading = (): void => window.motleyLoading.fail();
