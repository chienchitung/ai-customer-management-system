/**
 * Which place in a column a dragged card belongs to: the one whose top edge is nearest to the card's.
 * `heights` are the other cards of the column in order, `top` is measured from the top of the column.
 */
export function nearestSlot(heights: number[], top: number, gap: number): number {
  let best = 0;
  let slotTop = 0;
  let distance = Math.abs(top);
  heights.forEach((height, i) => {
    slotTop += height + gap;
    const d = Math.abs(top - slotTop);
    if (d < distance) { distance = d; best = i + 1; }
  });
  return best;
}
