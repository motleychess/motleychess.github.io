// Beat my deal link: everything travels after the #, so no server sees it.
// #d=1.<16 their letters><16 your letters>.<moves>.<palette><flip><low>.<name>
// <flip> is 0 or 1, and 2 more when the poster has tiles.
export function encodeDeal({ board, moves, paletteIndex, flip, low, tiles, name = '' }) {
  const them = board.slice(0, 16).join(''), you = board.slice(48).join('').toLowerCase();
  return '#d=1.' + them + you + '.' + moves + '.' + paletteIndex + ((flip ? 1 : 0) + (tiles ? 2 : 0)) + (low ? 1 : 0) + '.' + encodeURIComponent([...name].slice(0, 12).join(''));
}
// Returns null for anything malformed. Show name as plain text, never as HTML.
export function decodeDeal(hash) {
  const m = /^#d=1\.([pnbrqk]{16})([pnbrqk]{16})\.([1-9]\d{0,2})\.(\d{1,2})([0-3])([01])\.([^.]*)$/.exec(hash);
  if (!m || m[1].replace(/[^k]/g, '').length !== 1 || m[2].replace(/[^k]/g, '').length !== 1 || m[1][4] !== 'k' || m[2][12] !== 'k') return null;
  let name = '';
  try { name = [...decodeURIComponent(m[7])].slice(0, 12).join(''); } catch { return null; }
  return { board: [...m[1], ...Array(32).fill(null), ...m[2].toUpperCase()], moves: +m[3], paletteIndex: +m[4], flip: m[5] % 2 === 1, low: m[6] === '1', tiles: m[5] > 1, name };
}
