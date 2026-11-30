import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import CelularLiberado from '../app/celular-liberado';
import CodigoResponsavel from '../app/codigo-responsavel';
import ParteFechada from '../app/parte-fechada';
import * as nativo from '../modules/protecao-android';
import { conferirCodigo, foiRestaurado, marcarRestaurado, reiniciarRestaurado } from '../src/bloqueio';

jest.mock('expo-router', () => ({ router: { replace: jest.fn(), back: jest.fn(), push: jest.fn() } }));
jest.mock('../modules/protecao-android', () => ({
  abrirEscolhaTelaInicial: jest.fn(),
  abrirAcessibilidade: jest.fn(),
  restaurarCelular: jest.fn(),
}));

const botao = (nome: string) => screen.getByRole('button', { name: nome });

beforeEach(() => {
  jest.clearAllMocks();
  reiniciarRestaurado();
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
  it('conferirCodigo sempre indisponível por enquanto', () => {
    expect(conferirCodigo('1234')).toBe('indisponivel');
  });

  it('teclado preenche e apaga; liberar ainda não confere', async () => {
    await render(<CodigoResponsavel />);
    expect(botao('Liberar o celular').props.accessibilityState?.disabled).toBe(true);
    for (const d of ['4', '7', '2']) await fireEvent.press(botao(d));
    expect(screen.getAllByText('•')).toHaveLength(3);
    await fireEvent.press(botao('Apagar'));
    expect(screen.getAllByText('•')).toHaveLength(2);
    for (const d of ['1', '9', '9']) await fireEvent.press(botao(d));
    expect(screen.getAllByText('•')).toHaveLength(4);
    await fireEvent.press(botao('Liberar o celular'));
    expect(screen.getByText('Ainda não dá para conferir o código neste celular.')).toBeTruthy();
    expect(nativo.restaurarCelular).not.toHaveBeenCalled();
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
