import { expect, test } from 'vitest';
import heads from '../kit/data/headlines.json';
import { FIRST_DAY, isSunday } from '../src/game/daily';
import { SAMPLE_ART_DAY, SAMPLE_FOUND } from '../src/game/hunt';
import { SAMPLE_DAY, SAMPLE_SHOWN, SAMPLE_SOLVED } from '../src/game/puzzle';
import { dareMessage, dealOfDay, linkRoute } from '../src/game/beat';
import { dailyCard, siteAddress, sundayCard } from '../src/game/share';

const HERE = 'https://motleychess.github.io/?screen=daily-solved#d=1';

test('a weekday, as in share-daily.png: the sample in its picture\'s set, the real day in the step 10 day rule\'s', () => {
  const { sample, ...real } = SAMPLE_SOLVED;
  expect(sample).toBe(true);
  expect(dailyCard(real, HERE).art).toMatchObject({ kind: 'daily', piece: 'n', n: 6, style: { palette: { name: 'Mint' }, look: 'tiles' } });
  expect(dailyCard(SAMPLE_SOLVED, HERE)).toMatchObject({
    lines: ['Six', 'knights'],
    art: { kind: 'daily', piece: 'n', n: 6, style: { palette: { name: 'Green' }, look: 'stripes' } },
    foot: { left: 'Mate in two. Second try.', right: '9 January', below: 'Motley Chess, motleychess.github.io' },
    text: 'Motley Chess, 9 January: Second try.',
    url: 'https://motleychess.github.io/',
    file: 'motley-chess-9-january.png',
  });
  expect(dailyCard({ ...SAMPLE_SOLVED, tries: 6 }, HERE)).toMatchObject({ foot: { left: 'Mate in two. Got there.' }, text: 'Motley Chess, 9 January: Got there.' });
});
test('a shown day says "Shown it" on the image and in the message', () => {
  expect(dailyCard(SAMPLE_SHOWN, HERE)).toMatchObject({ foot: { left: 'Mate in two. Shown it.' }, text: 'Motley Chess, 9 January: Shown it.', url: 'https://motleychess.github.io/' });
});
test('once that day\'s Beat deal is won, Share dares the friend to beat it, with the dare link; the image is the same', () => {
  const deal = dealOfDay(SAMPLE_DAY), url = dareMessage({ deal, moves: 24, name: '', href: HERE }).url;
  const plain = dailyCard(SAMPLE_SOLVED, HERE), dared = dailyCard(SAMPLE_SOLVED, HERE, { moves: 24, url, today: true });
  expect(dared.text).toBe('Motley Chess, 9 January: Second try. I also won today’s deal in 24 moves. Can you beat it?');
  expect(dared.url).toBe(url);
  expect(url.startsWith('https://motleychess.github.io/#d=')).toBe(true);
  expect(linkRoute(new URL(url).hash)).toMatchObject({ name: 'dare-open', params: { deal: { armies: deal.armies }, dare: { name: '', moves: 24 } } });
  expect({ ...dared, text: plain.text, url: plain.url }).toEqual(plain);
  expect(dailyCard(SAMPLE_SOLVED, HERE, { moves: 1, url, today: false }).text).toBe('Motley Chess, 9 January: Second try. I also won that day’s deal in 1 move. Can you beat it?');
});
test('a Sunday, as in share-sunday.png', () => {
  expect(sundayCard(SAMPLE_FOUND, HERE)).toEqual({
    lines: ['Found in', 'nine'],
    art: { kind: 'sunday', pieces: 'qrnn', artDay: SAMPLE_ART_DAY },
    foot: { left: 'Sunday special. Par 10.', right: '10 January', below: 'Motley Chess, motleychess.github.io' },
    text: 'Motley Chess, 10 January: Found in nine.',
    url: 'https://motleychess.github.io/',
    file: 'motley-chess-10-january.png',
  });
  expect(sundayCard({ ...SAMPLE_FOUND, looks: 61 }, HERE).lines).toEqual(['Got', 'there']);
});
test('the address comes from where the site runs', () => {
  expect(['https://motleychess.com/', 'https://motleychess.com', 'https://a.github.io/m/index.html?x=1#y', 'http://localhost:5173/', 'https://a.github.io/m'].map(siteAddress))
    .toEqual(['motleychess.com', 'motleychess.com', 'a.github.io/m', 'localhost:5173', 'a.github.io/m']);
});
test('every headline that can be shared has been measured', () => {
  const keys = new Set(Object.keys(heads));
  for (let day = FIRST_DAY; day < FIRST_DAY + 365; day++) if (!isSunday(day)) expect(keys).toContain(dailyCard({ ...SAMPLE_SOLVED, day }, HERE).lines.join('|'));
  for (let looks = 0; looks < 70; looks++) expect(keys).toContain(sundayCard({ ...SAMPLE_FOUND, looks }, HERE).lines.join('|'));
});
