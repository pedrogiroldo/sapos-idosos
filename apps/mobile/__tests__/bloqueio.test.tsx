import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { BackHandler, Linking, StyleSheet } from 'react-native';

import Bloqueio from '../app/bloqueio';
import * as nativo from '../modules/protecao-android';

jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn() },
  useFocusEffect: (efeito: () => void | (() => void)) => {
    const { useEffect } = jest.requireActual('react');
    useEffect(() => efeito(), [efeito]);
  },
}));
jest.mock('../modules/protecao-android', () => ({ estadoBloqueio: jest.fn(), liberar: jest.fn() }));

const mock = (f: unknown) => f as jest.Mock;
const BLOQUEADO = {
  bloqueado: true,
  motivo: 'Número novo pedindo dinheiro',
  frase: 'Não faça o Pix. Ligue para o seu filho no número de sempre e pergunte se foi ele.',
};

beforeEach(() => {
  jest.clearAllMocks();
  mock(nativo.estadoBloqueio).mockReturnValue(BLOQUEADO);
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
});

async function digitarCodigo(codigo: string) {
  await fireEvent.press(screen.getByRole('button', { name: 'Responsável: liberar' }));
  await fireEvent.changeText(screen.getByLabelText('Código de 6 números'), codigo);
  await fireEvent.press(screen.getByRole('button', { name: 'Liberar' }));
}

describe('tela de bloqueio', () => {
  it('mostra o título, o motivo, a frase e os 4 contatos de emergência', async () => {
    await render(<Bloqueio />);
    expect(screen.getByText('WhatsApp, Facebook e SMS estão pausados.')).toBeTruthy();
    expect(screen.getByText(BLOQUEADO.motivo)).toBeTruthy();
    expect(screen.getByText(BLOQUEADO.frase)).toBeTruthy();
    const contatos: [string, string][] = [
      ['Ligar para o Pedro', 'tel:+5511999990001'],
      ['Polícia · 190', 'tel:190'],
      ['SAMU · 192', 'tel:192'],
      ['Bombeiros · 193', 'tel:193'],
    ];
    for (const [nome, url] of contatos) {
      const botao = screen.getByRole('button', { name: nome });
      expect(StyleSheet.flatten(botao.props.style).minHeight).toBeGreaterThanOrEqual(64);
      await fireEvent.press(botao);
      expect(Linking.openURL).toHaveBeenLastCalledWith(url);
    }
  });

  it('código certo volta para /inicio', async () => {
    mock(nativo.liberar).mockReturnValue('liberado');
    await render(<Bloqueio />);
    await digitarCodigo('123456');
    expect(nativo.liberar).toHaveBeenCalledWith('123456');
    expect(router.replace).toHaveBeenCalledWith('/inicio');
  });

  it('código errado avisa e continua na tela', async () => {
    mock(nativo.liberar).mockReturnValue('codigo_errado');
    await render(<Bloqueio />);
    await digitarCodigo('000000');
    expect(screen.getByText('Código errado. Peça um código novo ao responsável.')).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('travado mostra a espera', async () => {
    mock(nativo.liberar).mockReturnValue('travado');
    await render(<Bloqueio />);
    await digitarCodigo('000000');
    expect(screen.getByText(/5 minutos/)).toBeTruthy();
  });

  it('voltar não sai da tela', async () => {
    let tratar: () => boolean = () => false;
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, f) => {
      tratar = f as typeof tratar;
      return { remove: jest.fn() };
    });
    await render(<Bloqueio />);
    expect(tratar()).toBe(true);
  });

  it('sem bloqueio, volta para /inicio', async () => {
    mock(nativo.estadoBloqueio).mockReturnValue({ bloqueado: false, motivo: null, frase: null });
    await render(<Bloqueio />);
    expect(router.replace).toHaveBeenCalledWith('/inicio');
  });
});
