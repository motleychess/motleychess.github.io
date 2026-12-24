import { test, expect } from '@playwright/test';
import { expectScreen, headline, readBoard, openPage } from './helpers';
import { btn, copyDare, goodMove, look, phone, turn } from './beat';

// Step 5 "done when": a link opened in a second browser gives the same armies and colours, and the same moves get the
// same replies. One player wins a deal and copies the link; two others, one without a worker, play the same moves.

const DEALS = [
  ['today, a Wednesday', '2027-02-10T12:00:00', 0], ['today, a Sunday', '2027-02-14T12:00:00', 0], ['today, a Monday', '2027-03-01T12:00:00', 0],
  ['rerolled twice', '2027-02-10T12:00:00', 2], ['rerolled three times', '2027-02-14T12:00:00', 3],
] as const;
for (const [kind, date, rerolls] of DEALS) {
  test(`a dare gives the same armies, colours and replies in two other browsers: ${kind}`, async ({ browser }) => {
    test.setTimeout(240_000);
    const me = await phone(browser, date);
    // Deals come from Math.random; fixed here so a failure can be repeated.
    await me.addInitScript(() => { let n = 0; Math.random = () => [0.137, 0.52, 0.803, 0.29][n++ % 4]!; });
    await openPage(me, '/');
    await btn(me, 'Beat').tap();
    for (let i = 0; i < rerolls; i++) { await me.waitForTimeout(450); await btn(me, 'Reroll').tap(); }
    await expectScreen(me, 'beat-poster');
    const poster = await look(me);
    await me.waitForTimeout(450);
    await btn(me, /^Play for/).tap();
    await expectScreen(me, 'beat-board');
    const table = await look(me), start = await readBoard(me);
    const moves: [number, number][] = [], boards: string[] = [], seen = new Map<string, number>();
    for (let b: string | null = start; b;) {
      expect(moves.length, 'a win within 60 moves').toBeLessThan(60);
      const m = goodMove(b, seen);
      moves.push(m);
      b = await turn(me, m);
      if (b) { boards.push(b); seen.set(b, (seen.get(b) ?? 0) + 1); }
    }
    await expectScreen(me, 'beat-won');
    await expect(headline(me)).toHaveAccessibleName(`Won in ${moves.length}`);
    await btn(me, 'Dare a friend').tap();
    await me.getByLabel('Your name (optional)').fill('Zoë');
    const link = await copyDare(me);
    await me.context().close();

    const play = async (blocked: boolean) => {
      // On another day, to prove the date does not matter.
      const friend = await phone(browser, '2027-05-20T09:00:00');
      let failed = 0;
      if (blocked) await friend.route('**/worker-*.js', (r) => { failed++; return r.abort(); });
      await openPage(friend, link);
      await expectScreen(friend, 'dare-open');
      await expect(headline(friend)).toHaveAccessibleName(`Beat ${moves.length}`);
      await expect(friend.getByText('Zoë dares you')).toBeVisible();
      expect(await look(friend)).toEqual(poster);
      await btn(friend, 'Take the dare').tap();
      await expectScreen(friend, 'beat-board');
      expect(await look(friend)).toEqual(table);
      expect(await readBoard(friend)).toBe(start);
      for (const [i, m] of moves.entries()) expect(await turn(friend, m), `the reply to move ${i + 1}`).toBe(boards[i] ?? null);
      await expectScreen(friend, 'dare-even');
      expect(failed > 0).toBe(blocked);
      await friend.context().close();
    };
    await Promise.all([play(false), play(true)]);
    test.info().annotations.push({ type: 'replies', description: `${kind}: ${boards.length} replies, link ${link}` });
    console.log(`${kind}: ${boards.length} replies compared twice; ${link}`);
  });
}
