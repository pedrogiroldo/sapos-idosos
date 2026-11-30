import { describe, expect, it } from 'vitest';

import {
  configPadrao,
  esquemaConfigEntrada,
  esquemaCorpoSincronizar,
  esquemaDestravar,
  esquemaEvento,
} from './index';

const padraoSemVersao = () => {
  const { versao: _versao, ...resto } = configPadrao('avisar');
  return resto;
};

const contato = (n: number) => ({
  id: `c${n}`,
  nome: `Contato ${n}`,
  parentesco: 'Filha',
  telefone: `+55119000001${String(n).padStart(2, '0')}`,
  cor: 'mensagens' as const,
  ajuda: false,
});

describe('configPadrao', () => {
  it('começa na versão 1 com a regra do celular e as quatro funções', () => {
    expect(configPadrao('bloquear')).toEqual({
      versao: 1,
      regraLigacoes: 'bloquear',
      numerosExtras: [],
      funcoes: ['ligar', 'mensagens', 'fotos', 'camera'],
      contatos: [],
    });
  });
});

describe('esquemaConfigEntrada', () => {
  const recusa = (mudanca: object) =>
    expect(esquemaConfigEntrada.safeParse({ ...padraoSemVersao(), ...mudanca }).success).toBe(false);

  it('aceita o padrão sem versão', () => {
    expect(esquemaConfigEntrada.safeParse(padraoSemVersao()).success).toBe(true);
  });

  it('recusa 7 funções', () => {
    recusa({ funcoes: ['ligar', 'mensagens', 'video', 'fotos', 'camera', 'ligar', 'fotos'] });
  });

  it('recusa função repetida', () => {
    recusa({ funcoes: ['ligar', 'ligar'] });
  });

  it('recusa função fora da lista', () => {
    recusa({ funcoes: ['ligar', 'remedios'] });
  });

  it('recusa 6 contatos', () => {
    recusa({ contatos: [1, 2, 3, 4, 5, 6].map(contato) });
  });

  it('aceita 5 contatos', () => {
    expect(
      esquemaConfigEntrada.safeParse({ ...padraoSemVersao(), contatos: [1, 2, 3, 4, 5].map(contato) }).success,
    ).toBe(true);
  });

  it('recusa número extra sem +55', () => {
    recusa({ numerosExtras: ['11900000001'] });
  });

  it('recusa 51 números extras', () => {
    const numeros = Array.from({ length: 51 }, (_, i) => `+55119000${String(i).padStart(5, '0')}`);
    recusa({ numerosExtras: numeros });
  });
});

describe('esquemaEvento', () => {
  const avisada = {
    id: '6f1d2a4e-0000-4000-8000-000000000001',
    tipo: 'ligacao_avisada',
    ocorridoEm: '2026-11-29T13:12:00.000Z',
    dados: { tipoGolpe: 'pix_urgente' },
  };

  it('aceita ligação avisada com tipo de golpe conhecido', () => {
    expect(esquemaEvento.safeParse(avisada).success).toBe(true);
  });

  it('recusa tipo de golpe inventado', () => {
    expect(esquemaEvento.safeParse({ ...avisada, dados: { tipoGolpe: 'inventado' } }).success).toBe(false);
  });

  it('recusa evento sem id', () => {
    const { id: _id, ...semId } = avisada;
    expect(esquemaEvento.safeParse(semId).success).toBe(false);
  });

  it.each(['mensagem_bloqueada', 'mensagem_avisada'])('aceita %s só com o tipo de golpe', (tipo) => {
    expect(esquemaEvento.safeParse({ ...avisada, tipo }).success).toBe(true);
  });

  it('aceita a resposta ao alerta', () => {
    expect(
      esquemaEvento.safeParse({
        id: 'e2',
        tipo: 'alerta_respondido',
        ocorridoEm: '2026-11-29T13:12:30.000Z',
        dados: { eventoId: avisada.id, resposta: 'nao_atender' },
      }).success,
    ).toBe(true);
  });
});

describe('esquemaCorpoSincronizar', () => {
  const corpo = {
    estado: { telaInicial: true, triagem: true, avisar: true, encerrar: false },
    regraAtual: 'avisar',
    versaoBase: 0,
    versaoConfig: 0,
    eventos: [],
  };

  it('aceita corpo sem eventos', () => {
    expect(esquemaCorpoSincronizar.safeParse(corpo).success).toBe(true);
  });

  it('guarda a leitura do WhatsApp e o código do responsável (passos da leitura de mensagens)', () => {
    const lido = esquemaCorpoSincronizar.parse({
      ...corpo,
      estado: { ...corpo.estado, leitorWhatsapp: false, responsavel: true },
    });
    expect(lido.estado).toMatchObject({ leitorWhatsapp: false, responsavel: true });
  });

  it('aceita o estado antigo, sem os passos da leitura de mensagens', () => {
    expect(esquemaCorpoSincronizar.parse(corpo).estado.leitorWhatsapp).toBeUndefined();
  });

  it('recusa regra desconhecida', () => {
    expect(esquemaCorpoSincronizar.safeParse({ ...corpo, regraAtual: 'talvez' }).success).toBe(false);
  });
});

describe('esquemaDestravar', () => {
  it('aceita sal e hash em base64', () => {
    expect(esquemaDestravar.safeParse({ sal: 'AAECAwQFBgcICQoLDA0ODw==', hash: 'x' }).success).toBe(true);
  });

  it('recusa sal vazio', () => {
    expect(esquemaDestravar.safeParse({ sal: '', hash: 'x' }).success).toBe(false);
  });
});
