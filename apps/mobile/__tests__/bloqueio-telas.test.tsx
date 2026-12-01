import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AppState } from 'react-native';

import CelularLiberado from '../app/celular-liberado';
import CodigoResponsavel from '../app/codigo-responsavel';
import ParteFechada from '../app/parte-fechada';
import * as nativo from '../modules/protecao-android';
import { sincronizar } from '../src/sincronizacao';
import { conferirCodigo, foiRestaurado, marcarRestaurado, reiniciarRestaurado } from '../src/vigia';

// Guarda as limpezas do useFocusEffect: chamá-las simula a tela perder o foco.
let mockAoSairDoFoco: (() => void)[] = [];
jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), back: jest.fn(), push: jest.fn() },
  useFocusEffect: (efeito: () => void | (() => void)) => {
    const { useEffect } = jest.requireActual('react');
    useEffect(() => {
      const limpar = efeito();
      if (limpar) mockAoSairDoFoco.push(limpar);
      return limpar;
    }, [efeito]);
  },
}));
jest.mock('../modules/protecao-android', () => ({
  abrirEscolhaTelaInicial: jest.fn(),
  abrirAcessibilidade: jest.fn(),
  restaurarCelular: jest.fn(),
  conferirCodigoDestravar: jest.fn(),
}));
jest.mock('../src/sincronizacao', () => ({ sincronizar: jest.fn(async () => 'ok') }));

const botao = (nome: string) => screen.getByRole('button', { name: nome });

beforeEach(() => {
  jest.clearAllMocks();
  reiniciarRestaurado();
  mockAoSairDoFoco = [];
});

describe('3a · parte fechada', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('mostra o aviso e volta ao início pelo botão', async () => {
    await render(<ParteFechada />);
    expect(screen.getByText('Essa parte do celular está fechada')).toBeTruthy();
    expect(screen.getByText('Voltamos para a tela inicial. Está tudo certo.')).toBeTruthy();
    await fireEvent.press(botao('Ir para o início'));
    expect(router.replace).toHaveBeenCalledWith('/inicio');
  });

  it('some sozinha em 10 s', async () => {
    await render(<ParteFechada />);
    await act(async () => {
      jest.advanceTimersByTime(9_999);
    });
    expect(router.replace).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(router.replace).toHaveBeenCalledWith('/inicio');
  });
});

describe('3b · código do responsável', () => {
  const digitar = async (codigo: string) => {
    for (const d of codigo) await fireEvent.press(botao(d));
  };
  const responder = (r: string) => (nativo.conferirCodigoDestravar as jest.Mock).mockReturnValue(r);

  it('conferirCodigo repassa o nativo e vira sem_codigo se ele lançar', () => {
    responder('errado');
    expect(conferirCodigo('1234')).toBe('errado');
    expect(nativo.conferirCodigoDestravar).toHaveBeenCalledWith('1234');
    (nativo.conferirCodigoDestravar as jest.Mock).mockImplementation(() => {
      throw new Error('sem nativo');
    });
    expect(conferirCodigo('1234')).toBe('sem_codigo');
  });

  it('teclado preenche e apaga', async () => {
    await render(<CodigoResponsavel />);
    expect(botao('Liberar o celular').props.accessibilityState?.disabled).toBe(true);
    await digitar('472');
    expect(screen.getAllByText('•')).toHaveLength(3);
    await fireEvent.press(botao('Apagar'));
    expect(screen.getAllByText('•')).toHaveLength(2);
    await digitar('99');
    expect(screen.getAllByText('•')).toHaveLength(4);
  });

  it('código certo abre o menu com as três opções', async () => {
    responder('certo');
    await render(<CodigoResponsavel />);
    await digitar('1234');
    await fireEvent.press(botao('Liberar o celular'));
    expect(botao('Voltar ao celular normal')).toBeTruthy();
    expect(botao('Painel de demonstração')).toBeTruthy();
    expect(botao('Cancelar')).toBeTruthy();
    expect(nativo.restaurarCelular).not.toHaveBeenCalled();
  });

  it('o título do menu é um cabeçalho', async () => {
    responder('certo');
    await render(<CodigoResponsavel />);
    await digitar('1234');
    await fireEvent.press(botao('Liberar o celular'));
    expect(screen.getByRole('header', { name: 'Código certo' })).toBeTruthy();
    await fireEvent.press(botao('Cancelar'));
  });

  it('ao perder o foco, o menu fecha e volta ao teclado vazio', async () => {
    responder('certo');
    await render(<CodigoResponsavel />);
    await digitar('1234');
    await fireEvent.press(botao('Liberar o celular'));
    expect(botao('Voltar ao celular normal')).toBeTruthy();
    await act(async () => mockAoSairDoFoco.forEach((f) => f()));
    expect(screen.queryByRole('button', { name: 'Voltar ao celular normal' })).toBeNull();
    expect(screen.getByText('Código do responsável')).toBeTruthy();
    expect(screen.queryAllByText('•')).toHaveLength(0);
    expect(botao('Liberar o celular').props.accessibilityState?.disabled).toBe(true);
  });

  it('ao ir para o fundo (botão de início), o menu fecha e volta ao teclado vazio', async () => {
    const ouvintes: ((estado: string) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, f) => {
      ouvintes.push(f as (estado: string) => void);
      return { remove: jest.fn() };
    });
    responder('certo');
    await render(<CodigoResponsavel />);
    await digitar('1234');
    await fireEvent.press(botao('Liberar o celular'));
    expect(botao('Voltar ao celular normal')).toBeTruthy();
    await act(async () => ouvintes.forEach((f) => f('background')));
    expect(screen.queryByRole('button', { name: 'Voltar ao celular normal' })).toBeNull();
    expect(screen.queryAllByText('•')).toHaveLength(0);
  });

  it('"Voltar ao celular normal" restaura o celular', async () => {
    responder('certo');
    await render(<CodigoResponsavel />);
    await digitar('1234');
    await fireEvent.press(botao('Liberar o celular'));
    await fireEvent.press(botao('Voltar ao celular normal'));
    expect(nativo.restaurarCelular).toHaveBeenCalled();
    expect(foiRestaurado()).toBe(true);
  });

  it('"Painel de demonstração" abre o painel', async () => {
    responder('certo');
    await render(<CodigoResponsavel />);
    await digitar('1234');
    await fireEvent.press(botao('Liberar o celular'));
    await fireEvent.press(botao('Painel de demonstração'));
    expect(router.replace).toHaveBeenCalledWith('/demo');
  });

  it('"Cancelar" volta ao início', async () => {
    responder('certo');
    await render(<CodigoResponsavel />);
    await digitar('1234');
    await fireEvent.press(botao('Liberar o celular'));
    await fireEvent.press(botao('Cancelar'));
    expect(router.replace).toHaveBeenCalledWith('/inicio');
  });

  it('código errado avisa e limpa as caixas', async () => {
    responder('errado');
    await render(<CodigoResponsavel />);
    await digitar('1234');
    await fireEvent.press(botao('Liberar o celular'));
    expect(screen.getByText('Código errado. Tente de novo.')).toBeTruthy();
    expect(screen.queryAllByText('•')).toHaveLength(0);
  });

  it('travado avisa para esperar', async () => {
    responder('travado');
    await render(<CodigoResponsavel />);
    await digitar('1234');
    await fireEvent.press(botao('Liberar o celular'));
    expect(screen.getByText('Muitas tentativas. Espere 5 minutos e tente de novo.')).toBeTruthy();
  });

  it('sem código avisa e tenta sincronizar', async () => {
    responder('sem_codigo');
    await render(<CodigoResponsavel />);
    await digitar('1234');
    await fireEvent.press(botao('Liberar o celular'));
    expect(screen.getByText('Este celular ainda não recebeu o código. Ligue a internet e tente de novo.')).toBeTruthy();
    expect(sincronizar).toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('sem código e sem parear vai para o parear da primeira vez', async () => {
    responder('sem_codigo');
    (sincronizar as jest.Mock).mockResolvedValueOnce('nao_pareado');
    await render(<CodigoResponsavel />);
    await digitar('1234');
    await fireEvent.press(botao('Liberar o celular'));
    await act(async () => undefined);
    expect(router.replace).toHaveBeenCalledWith('/parear?primeira=1');
  });
});

describe('3c · celular liberado', () => {
  it('escolher a tela inicial e bloquear de novo', async () => {
    marcarRestaurado();
    await render(<CelularLiberado />);
    expect(screen.getByText('Celular liberado')).toBeTruthy();
    await fireEvent.press(botao('Escolher a tela inicial'));
    expect(nativo.abrirEscolhaTelaInicial).toHaveBeenCalled();
    await fireEvent.press(botao('Bloquear de novo'));
    expect(nativo.abrirAcessibilidade).toHaveBeenCalled();
    expect(foiRestaurado()).toBe(false);
  });
});
