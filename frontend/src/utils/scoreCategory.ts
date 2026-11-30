export type ScoreCategory = {
  label: 'Baixo' | 'Regular' | 'Bom' | 'Excelente';
  color: string;
  bg: string;
  bar: string;
  hex: string;
};

const SCORE_CATEGORIES: Array<{ min: number; category: ScoreCategory }> = [
  { min: 701, category: { label: 'Excelente', color: 'text-green-700', bg: 'bg-green-100', bar: 'bg-green-600', hex: '#067647' } },
  { min: 501, category: { label: 'Bom', color: 'text-green-700', bg: 'bg-green-50', bar: 'bg-green-500', hex: '#067647' } },
  { min: 301, category: { label: 'Regular', color: 'text-amber-700', bg: 'bg-amber-100', bar: 'bg-amber-500', hex: '#B54708' } },
  { min: 0, category: { label: 'Baixo', color: 'text-red-700', bg: 'bg-red-100', bar: 'bg-red-600', hex: '#B42318' } },
];

export function getScoreCategory(score: number): ScoreCategory {
  const boundedScore = Math.max(0, Math.min(1000, score));
  return SCORE_CATEGORIES.find(({ min }) => boundedScore >= min)!.category;
}
