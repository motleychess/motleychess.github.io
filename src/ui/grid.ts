// One Tab stop for a grid of square buttons: arrow keys, Home and End move focus inside it.
export function arrowGrid(el: HTMLElement, cells: HTMLButtonElement[], cols: number) {
  let at = 0;
  const last = cols - 1, rows = Math.ceil(cells.length / cols);

  // Makes cell i the one in the Tab order, without moving focus.
  function rove(i: number) {
    cells[at]!.tabIndex = -1;
    at = i;
    cells[at]!.tabIndex = 0;
  }
  function focus(i: number) {
    rove(i);
    cells[i]!.focus();
  }
  rove(0);

  el.addEventListener('keydown', (e) => {
    const i = cells.indexOf(e.target as HTMLButtonElement);
    if (i < 0) return;
    const r = Math.floor(i / cols), c = i % cols;
    const to = ({
      ArrowLeft: c > 0 ? i - 1 : i, ArrowRight: c < last ? i + 1 : i,
      ArrowUp: r > 0 ? i - cols : i, ArrowDown: r < rows - 1 ? i + cols : i,
      Home: r * cols, End: r * cols + last,
    } as Record<string, number>)[e.key];
    if (to === undefined) return;
    e.preventDefault();
    focus(to);
  });

  return { rove, focus };
}
