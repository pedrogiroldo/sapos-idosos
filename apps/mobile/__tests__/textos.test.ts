import {
  descreverAtendida,
  descreverTipo,
  ehEmergencia,
  formatarDigitando,
  formatarNumero,
  formatarTelefone,
  normalizarNumero,
  podeLigar,
} from '../src/textos';

describe('formatarTelefone', () => {
  it('formata celular com 9 dígitos', () => {
    expect(formatarTelefone('+5511900000001')).toBe('(11) 90000-0001');
  });
  it('formata fixo', () => {
    expect(formatarTelefone('+551133334444')).toBe('(11) 3333-4444');
  });
  it('devolve o resto sem mudar', () => {
    expect(formatarTelefone('+14155550100')).toBe('+14155550100');
    expect(formatarTelefone('abc')).toBe('abc');
    expect(formatarTelefone('')).toBe('');
  });
});

describe('descreverTipo', () => {
  it('descreve cada tipo', () => {
    expect(descreverTipo('falso_banco')).toBe('Finge ser do banco');
    expect(descreverTipo('falso_parente')).toBe('Finge ser alguém da família');
    expect(descreverTipo('falso_inss')).toBe('Finge ser do INSS');
    expect(descreverTipo('pix_urgente')).toBe('Pede Pix com pressa');
    expect(descreverTipo('codigo_verificacao')).toBe('Pede um código que chegou para você');
    expect(descreverTipo('link_falso')).toBe('Manda um link falso');
    expect(descreverTipo('outro')).toBe('Esse número já foi denunciado');
  });
});

describe('normalizarNumero', () => {
  it('normaliza para E.164 brasileiro', () => {
    for (const bruto of ['11987654321', '+5511987654321', '011987654321', '01511987654321']) {
      expect(normalizarNumero(bruto)).toBe('+5511987654321');
    }
  });
  it('rejeita o que não parece número brasileiro', () => {
    expect(normalizarNumero('190')).toBeNull();
  });
});

describe('ehEmergencia', () => {
  it('reconhece números de emergência', () => {
    expect(ehEmergencia('190')).toBe(true);
    expect(ehEmergencia('192')).toBe(true);
    expect(ehEmergencia('100')).toBe(true);
    expect(ehEmergencia('180')).toBe(true);
    expect(ehEmergencia('188')).toBe(true);
    expect(ehEmergencia('19')).toBe(false);
    expect(ehEmergencia('200')).toBe(false);
  });
});

describe('formatarDigitando', () => {
  it('formata conforme a pessoa digita', () => {
    expect(formatarDigitando('')).toBe('');
    expect(formatarDigitando('11987654321')).toBe('(11) 98765-4321');
    expect(formatarDigitando('1198765432')).toBe('(11) 9876-5432');
    expect(formatarDigitando('190')).toBe('190');
    expect(formatarDigitando('*144#')).toBe('*144#');
  });
});

describe('podeLigar', () => {
  it('exige 3 ou mais caracteres', () => {
    expect(podeLigar('19')).toBe(false);
    expect(podeLigar('190')).toBe(true);
  });
});

describe('formatarNumero', () => {
  it('formata celular e fixo brasileiros', () => {
    expect(formatarNumero('+5511988880001')).toBe('(11) 98888-0001');
    expect(formatarNumero('+551133334444')).toBe('(11) 3333-4444');
  });
  it('diz "Número oculto" quando não há número', () => {
    expect(formatarNumero(null)).toBe('Número oculto');
  });
  it('devolve outros formatos como estão', () => {
    expect(formatarNumero('+14155550100')).toBe('+14155550100');
  });
});

describe('descreverAtendida', () => {
  it('descreve cada tipo', () => {
    expect(descreverAtendida('golpe_barrado')).toBe('A assistente não deixou passar');
    expect(descreverAtendida('ligacao_aprovada')).toBe('A assistente passou para você');
    expect(descreverAtendida('desistiu')).toBe('Desligou antes de dizer quem era');
  });
});
