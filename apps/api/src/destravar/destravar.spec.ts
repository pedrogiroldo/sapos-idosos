import { derivar, sortearCodigo } from './destravar.js';

describe('código de destravar', () => {
  it('bate com o vetor de teste compartilhado com o Kotlin', () => {
    expect(derivar('1234', 'AAECAwQFBgcICQoLDA0ODw==').hash).toBe('hp5sg1DFvrCsw5n7qsO2DSIEM4lrJqZHc00NjxWG4fo=');
  });

  it('sorteia sempre 4 dígitos, com zeros à esquerda', () => {
    for (let i = 0; i < 200; i++) expect(sortearCodigo()).toMatch(/^\d{4}$/);
  });

  it('sorteia um sal de 16 bytes quando não recebe sal', () => {
    expect(Buffer.from(derivar('0042').sal, 'base64')).toHaveLength(16);
  });

  it('dá sais diferentes para o mesmo código', () => {
    expect(derivar('1234').sal).not.toBe(derivar('1234').sal);
  });
});
