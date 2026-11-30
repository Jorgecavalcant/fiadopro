import { describe, expect, it } from 'vitest';
import { getScoreCategory } from './scoreCategory';

describe('getScoreCategory', () => {
  it.each([
    [0, 'Baixo'], [300, 'Baixo'], [301, 'Regular'], [500, 'Regular'],
    [501, 'Bom'], [650, 'Bom'], [700, 'Bom'], [701, 'Excelente'], [1000, 'Excelente'],
  ])('classifies score %i as %s', (score, label) => {
    expect(getScoreCategory(score).label).toBe(label);
  });
});
