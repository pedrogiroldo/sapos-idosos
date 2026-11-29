// Deixa o texto fácil de comparar: minúsculas, sem acento, espaços juntos e
// sem os disfarces mais comuns de "pix" (p1x, p.i.x, plx).
export function normalizar(texto: string): string {
  return texto
    // Caracteres invisíveis (zero-width etc.) somem antes de tudo: escondem palavras das regras.
    .replace(/\p{Cf}/gu, '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\bp[\s.]?[i1l][\s.]?x\b/g, 'pix');
}
