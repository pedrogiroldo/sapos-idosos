import { comoResultado, verificarDeterministico } from '@sapos/regras';

import { formatarResposta } from './formatar.js';

const CASO_BASE =
  'Oi mãe, troquei de número. Salva esse. Consegue fazer um Pix de R$ 1.800 pra mim? É urgente, te devolvo amanhã.';

describe('formatarResposta', () => {
  it('golpe: título, motivos e o que fazer', () => {
    const regras = verificarDeterministico(CASO_BASE);
    if (regras.veredito !== 'golpe') throw new Error('esperava golpe');
    const texto = formatarResposta(comoResultado(regras));
    expect(texto.startsWith('Pare. É golpe.')).toBe(true);
    for (const motivo of regras.motivos) expect(texto).toContain(`• ${motivo}`);
    expect(texto).toContain('Não faça o Pix. Ligue para o seu filho no número de sempre e pergunte se foi ele.');
    expect(texto).not.toMatch(/seguro/i);
  });

  it('sem certeza', () => {
    const texto = formatarResposta({ veredito: 'sem_certeza', frase: 'Pergunte para a família.', motivos: [], origem: 'ia' });
    expect(texto).toBe('Não deu para ter certeza.\n\nPergunte para a família.');
  });

  it('parece seguro nunca vira "É seguro"', () => {
    const texto = formatarResposta({
      veredito: 'parece_seguro',
      frase: 'Parece uma mensagem comum.',
      motivos: ['Não pede dinheiro'],
      origem: 'ia',
    });
    expect(texto.startsWith('Parece seguro.')).toBe(true);
    expect(texto).not.toMatch(/^É seguro/m);
  });
});
