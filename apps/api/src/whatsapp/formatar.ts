import type { ResultadoVerificacao, Veredito } from '@sapos/regras';

export const RESPOSTA_COMO_USAR =
  'Oi! Encaminhe aqui a mensagem que você achou estranha que eu olho para você.';
export const RESPOSTA_MUITO_LONGA = 'Essa mensagem é muito grande. Mande só a parte que você achou estranha.';

// "Seguro" não aparece sozinho: o máximo é "Parece seguro".
const TITULOS: Record<Veredito, string> = {
  golpe: 'Pare. É golpe.',
  parece_seguro: 'Parece seguro.',
  sem_certeza: 'Não deu para ter certeza.',
};

export function formatarResposta(r: ResultadoVerificacao): string {
  const partes = [TITULOS[r.veredito]];
  if (r.motivos.length) partes.push(r.motivos.slice(0, 3).map((m) => `• ${m}`).join('\n'));
  partes.push(r.frase);
  return partes.join('\n\n');
}
