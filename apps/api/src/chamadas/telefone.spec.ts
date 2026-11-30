import { mesmoTelefone, normalizarTelefone } from './telefone.js';

describe('normalizarTelefone', () => {
  it('aceita com máscara, com e sem +55', () => {
    expect(normalizarTelefone('(11) 90000-0001')).toBe('+5511900000001');
    expect(normalizarTelefone('+55 11 90000-0001')).toBe('+5511900000001');
    expect(normalizarTelefone('123')).toBeNull();
  });
});

// Números sintéticos. A operadora entrega o From como +55DDNNNNNNNNN; a config pode estar
// gravada com ou sem o 9 extra do celular.
describe('mesmoTelefone', () => {
  const CONFIG = '+5543900000001';

  it.each([
    ['+5543900000001'],
    ['5543900000001'],
    ['43900000001'],
    ['(43) 90000-0001'],
    ['043900000001'], // 0 + DDD
    ['01543900000001'], // 0 + operadora (15) + DDD
    ['0155543900000001'], // 0 + operadora + 55 + DDD
    ['+554300000001'], // sem o 9 extra
    ['4300000001'],
  ])('%s casa com a config', (from) => {
    expect(mesmoTelefone(from, CONFIG)).toBe(true);
    expect(mesmoTelefone(CONFIG, from)).toBe(true);
  });

  it('config sem o 9 casa com o From com o 9', () => {
    expect(mesmoTelefone('+5543900000001', '+554300000001')).toBe(true);
  });

  it.each([
    ['+5543900000002'], // outro número
    ['+5511900000001'], // outro DDD
    ['+14155550100'], // estrangeiro
    [''],
    [null],
    [undefined],
  ])('%s não casa', (from) => {
    expect(mesmoTelefone(from, CONFIG)).toBe(false);
  });

  it('fixo (sem 9) não perde o primeiro dígito', () => {
    expect(mesmoTelefone('+554333330001', '+554333330001')).toBe(true);
    expect(mesmoTelefone('+554333330001', '+554333330002')).toBe(false);
  });
});
