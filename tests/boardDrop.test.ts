import { describe, expect, it } from 'vitest';
import { nearestSlot } from '../lib/boardDrop';

describe('nearestSlot', () => {
  const heights = [100, 60, 100]; // tops at 0, 108, 176; the end at 284
  it('switches half way between two places', () => {
    expect(nearestSlot(heights, 53, 8)).toBe(0);
    expect(nearestSlot(heights, 55, 8)).toBe(1);
    expect(nearestSlot(heights, 150, 8)).toBe(2);
  });
  it('uses the first and last place beyond the cards', () => {
    expect(nearestSlot(heights, -300, 8)).toBe(0);
    expect(nearestSlot(heights, 900, 8)).toBe(3);
    expect(nearestSlot([], 400, 8)).toBe(0);
  });
});
