export type ArtSlot = 'faixa' | 'tela_cheia';

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ACCEPTED_EXTENSION = /\.(jpe?g|png|webp)$/i;
const RECOMMENDED = {
  faixa: { width: 358, height: 92 },
  tela_cheia: { width: 390, height: 844 },
};

export function artLabel(slot: ArtSlot): string {
  return slot === 'faixa' ? 'Arte da faixa' : 'Arte de tela cheia';
}

export function validateArtFile(
  file: Pick<File, 'name' | 'size' | 'type'>,
  slot: ArtSlot,
): string | null {
  const label = artLabel(slot);
  if (file.size === 0) return `${label}: o arquivo está vazio. Escolha outra imagem.`;
  if (file.size > MAX_FILE_BYTES)
    return `${label}: o arquivo passa de 2 MB. Escolha uma imagem menor.`;
  if (!ACCEPTED_TYPES.has(file.type) && !ACCEPTED_EXTENSION.test(file.name)) {
    return `${label}: formato não aceito. Envie JPG, PNG ou WebP.`;
  }
  return null;
}

export function artDimensions(width: number, height: number, slot: ArtSlot) {
  const expected = RECOMMENDED[slot];
  const ratio = width / height;
  const recommendedRatio = expected.width / expected.height;
  const ratioMismatch = Math.abs(ratio / recommendedRatio - 1) > 0.05;
  const matches = width === expected.width && height === expected.height;
  const size = `${width} × ${height} px · proporção ${ratio.toFixed(2)}:1${
    matches
      ? ' · tamanho recomendado'
      : ` · recomendado: ${expected.width} × ${expected.height} px (${recommendedRatio.toFixed(2)}:1)`
  }`;
  return { size, ratioMismatch };
}
