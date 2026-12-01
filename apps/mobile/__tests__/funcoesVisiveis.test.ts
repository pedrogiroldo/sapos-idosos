import { esquemaFuncao } from '@sapos/contratos';

import { atalhos } from '../src/atalhos';
import { atalhosVisiveis, FUNCAO_ATALHO } from '../src/funcoesVisiveis';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-intent-launcher', () => ({ startActivityAsync: jest.fn() }));
jest.mock('../modules/protecao-android', () => ({ abrirApp: jest.fn() }));

const ids = (lista: { id: string }[]) => lista.map((a) => a.id);

describe('atalhosVisiveis', () => {
  it('sem configuração da família (não pareado): mostra todos', () => {
    expect(ids(atalhosVisiveis(atalhos, null, false))).toEqual(ids(atalhos));
  });

  it('mostra só as funções ligadas pelo responsável, mais Alarmes, na ordem da tela', () => {
    expect(ids(atalhosVisiveis(atalhos, ['camera', 'ligar'], false))).toEqual(['ligar', 'foto', 'alarmes']);
  });

  it('tudo desligado: sobra só Alarmes, que o responsável não controla', () => {
    expect(ids(atalhosVisiveis(atalhos, [], false))).toEqual(['alarmes']);
  });

  it('com bloqueio, o WhatsApp some mesmo ligado', () => {
    expect(ids(atalhosVisiveis(atalhos, ['ligar', 'mensagens'], true))).toEqual(['ligar', 'alarmes']);
  });

  it('cada função do responsável vira um botão que existe na tela', () => {
    for (const f of esquemaFuncao.options) expect(ids(atalhos)).toContain(FUNCAO_ATALHO[f]);
    expect(FUNCAO_ATALHO).toEqual({ ligar: 'ligar', mensagens: 'whatsapp', video: 'video', fotos: 'galeria', camera: 'foto' });
  });
});
