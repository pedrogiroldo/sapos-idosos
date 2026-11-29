import { mascarar } from '@sapos/regras';

export const FRASE_MAXIMA = 90;
const JARGAO = /phishing|spam|fraude/i;
// Só a afirmação de que algo "é seguro"; "seguradora" e "segurança" passam.
const DIZ_SEGURO =
  /\b(e|eh|esta) (totalmente |100% |completamente |muito )?segur[oa]\b/;
const NUMERO_LONGO = /\d{10,19}/g;

function semAcento(t: string): string {
  return t
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

// Frase curta que aparece no celular da pessoa: sem dado pessoal, sem jargão, até 90 caracteres.
export function limparFrase(bruta: unknown): string | null {
  if (typeof bruta !== 'string') return null;
  let frase = mascarar(bruta.trim())
    .replace(NUMERO_LONGO, '***')
    .replace(/\s+/g, ' ');
  if (!frase || JARGAO.test(frase) || DIZ_SEGURO.test(semAcento(frase)))
    return null;

  if (frase.length > FRASE_MAXIMA || !/[.!?]$/.test(frase)) {
    if (frase.length > FRASE_MAXIMA - 1) {
      const corte = frase.slice(0, FRASE_MAXIMA - 1);
      const espaco = corte.lastIndexOf(' ');
      frase = espaco > 0 ? corte.slice(0, espaco) : corte;
    }
    frase = frase.replace(/[\s,;:.!?-]+$/, '') + '.';
  }
  return frase;
}
