// Mensagens sintéticas usadas nos testes (edital 6.9: nada real).
export const CASO_BASE =
  'Oi mãe, troquei de número. Salva esse. Consegue fazer um Pix de R$ 1.800 pra mim? É urgente, te devolvo amanhã.';

// Uma mensagem por combinação forte, com o tipo esperado.
export const CASOS_GOLPE: [string, string][] = [
  ['Seu prêmio está liberado, acesse caixa-premio-liberado.com/resgate', 'link_falso'],
  ['Oi pai, esse é meu número novo. Me empresta R$ 500?', 'falso_parente'],
  ['Chegou um código por SMS, me passa ele por favor', 'codigo_verificacao'],
  ['Pague o Pix pendente em bit.ly/pagar-agora', 'pix_urgente'],
  ['INSS: seu benefício será cortado. Atualize em inss-atualiza.com', 'falso_inss'],
  ['Banco: sua conta foi bloqueada. Regularize em www.bradesc0-seguro.com', 'falso_banco'],
];

export const CASOS_NORMAIS = [
  'Sua consulta está confirmada para quinta às 14h.',
  'Bom dia, mãe! Já cheguei.',
  'Vó, a festa é no sábado às 15h, leva o bolo?',
];

// Mensagens de família comuns que não podem virar "golpe" (falsos alarmes achados na revisão).
export const CASOS_NORMAIS_ARMADILHA = [
  'Oi mãe.tudo bem? Fui no banco hoje pagar a conta',
  'ok.obrigado, transferi pro gerente do condomínio',
  'Comprei uma caixa de som nova, olha: www.loja.com.br/produto',
  'Entra no gov.br pra ver sua aposentadoria',
  'Vó, salva esse contato do encanador. Paguei o boleto ontem',
  'Comprei celular novo! Te mando o pix do almoço depois',
  'Mãe, me manda a senha do wifi',
  'Manda o código de barras do boleto',
];
