const MASCARA = '***';

// Sequência de 13 a 19 dígitos, com espaço ou hífen opcional entre eles.
const CARTAO = /(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g;
const CPF = /(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/g;
// +55 opcional, DDD com ou sem parênteses, 8 ou 9 dígitos. Os limites impedem
// que um pedaço de uma sequência maior de números vire telefone.
const TELEFONE = /(?<![\d\w])(?<!\d[ -])(?:\+?55[ -]?)?\(?\d{2}\)?[ -]?9?\d{4}[ -]?\d{4}(?!\d)(?![ -]\d)/g;
// Sem DDD (muito comum): 8 ou 9 dígitos. Não pega pedaços de valores (1.234.567) nem de sequências maiores.
const TELEFONE_SEM_DDD = /(?<![\d\w.,])(?<!\d[ -])9?\d{4}[ -]?\d{4}(?![\d.,]\d)(?!\d)(?![ -]\d)/g;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

function passaNoLuhn(digitos: string): boolean {
  let soma = 0;
  for (let i = 0; i < digitos.length; i++) {
    let d = Number(digitos[digitos.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    soma += d;
  }
  return soma % 10 === 0;
}

// Troca CPF, telefone, cartão e e-mail por *** antes de o texto sair do aparelho (LGPD).
export function mascarar(texto: string): string {
  return texto
    .replace(CARTAO, (trecho) => (passaNoLuhn(trecho.replace(/\D/g, '')) ? MASCARA : trecho))
    .replace(EMAIL, MASCARA)
    .replace(CPF, MASCARA)
    .replace(TELEFONE, MASCARA)
    .replace(TELEFONE_SEM_DDD, MASCARA);
}
