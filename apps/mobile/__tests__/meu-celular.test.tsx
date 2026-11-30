import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import MeuCelular from '../app/meu-celular';
import { useEstadoCelular } from '../src/estadoCelular';
import { useLanterna } from '../src/lanterna';

jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn() } }));
jest.mock('../src/estadoCelular', () => ({ BATERIA_FRACA: 15, useEstadoCelular: jest.fn() }));
jest.mock('../src/lanterna', () => ({ useLanterna: jest.fn() }));

const mock = (f: unknown) => f as jest.Mock;
const alternar = jest.fn();

async function montar(
  celular: { bateria?: number | null; carregando?: boolean; internet?: 'wifi' | 'dados' | 'nenhuma' | null; sinal?: number | null } = {},
  lanterna: { disponivel?: boolean; acesa?: boolean } = {},
) {
  mock(useEstadoCelular).mockReturnValue({ bateria: 50, carregando: false, internet: 'wifi', sinal: 4, ...celular });
  mock(useLanterna).mockReturnValue({ disponivel: true, acesa: false, alternar, ...lanterna });
  await render(<MeuCelular />);
}

beforeEach(() => jest.clearAllMocks());

describe('Meu celular', () => {
  it.each([
    [82, 'Bateria 82%', 'Não precisa carregar agora'],
    [12, 'Bateria 12%', 'Coloque o celular para carregar'],
    [null, 'Bateria', 'Não deu para ver agora'],
  ])('bateria %p', async (bateria, titulo, frase) => {
    await montar({ bateria });
    expect(screen.getByText(titulo)).toBeTruthy();
    expect(screen.getByText(frase)).toBeTruthy();
  });

  it('carregando diz que está carregando, mesmo fraca', async () => {
    await montar({ bateria: 10, carregando: true });
    expect(screen.getByText('Bateria 10%')).toBeTruthy();
    expect(screen.getByText('Está carregando')).toBeTruthy();
  });

  it.each([
    [3, 'Sinal bom', 'Dá para ligar e receber ligações'],
    [4, 'Sinal bom', 'Dá para ligar e receber ligações'],
    [1, 'Sinal fraco', 'A ligação pode falhar'],
    [2, 'Sinal fraco', 'A ligação pode falhar'],
    [0, 'Sem sinal', 'Não dá para ligar agora'],
    [null, 'Sinal', 'Não deu para ver agora'],
  ])('sinal %p', async (sinal, titulo, frase) => {
    await montar({ sinal });
    expect(screen.getByText(titulo)).toBeTruthy();
    expect(screen.getByText(frase)).toBeTruthy();
  });

  it.each([
    ['wifi', 'Internet ligada', 'Pelo Wi-Fi'],
    ['dados', 'Internet ligada', 'Pelos dados do celular'],
    ['nenhuma', 'Sem internet', 'Mensagens e vídeos não vão chegar'],
  ] as const)('internet %p', async (internet, titulo, frase) => {
    await montar({ internet });
    expect(screen.getByText(titulo)).toBeTruthy();
    expect(screen.getByText(frase)).toBeTruthy();
  });

  it('cartão de internet abre o Wi-Fi', async () => {
    await montar({ internet: 'nenhuma' });
    await fireEvent.press(screen.getByText('Sem internet'));
    expect(router.push).toHaveBeenCalledWith('/wifi');
  });

  it('lanterna acende ao tocar', async () => {
    await montar();
    fireEvent.press(screen.getByText('Acender lanterna'));
    expect(alternar).toHaveBeenCalledTimes(1);
  });

  it('lanterna acesa mostra Apagar', async () => {
    await montar({}, { acesa: true });
    expect(screen.getByText('Apagar lanterna')).toBeTruthy();
  });

  it('sem flash esconde a lanterna', async () => {
    await montar({}, { disponivel: false });
    expect(screen.queryByText('Acender lanterna')).toBeNull();
  });

  it('Voltar chama router.back()', async () => {
    await montar();
    fireEvent.press(screen.getByText('Voltar'));
    expect(router.back).toHaveBeenCalled();
  });

  it('bateria na borda de BATERIA_FRACA', async () => {
    await montar({ bateria: 15 });
    expect(screen.getByText('Coloque o celular para carregar')).toBeTruthy();
  });

  it('bateria acima da borda', async () => {
    await montar({ bateria: 16 });
    expect(screen.getByText('Não precisa carregar agora')).toBeTruthy();
  });

  it('cartões dividem o espaço e textos limitam a 2 linhas', async () => {
    await montar();
    const cartoes = screen.getAllByTestId('cartao');
    expect(cartoes).toHaveLength(3);
    cartoes.forEach((c) => expect(StyleSheet.flatten(c.props.style).flex).toBe(1));
    [...screen.getAllByTestId('cartao-titulo'), ...screen.getAllByTestId('cartao-frase')].forEach(
      (t) => expect(t.props.numberOfLines).toBe(2),
    );
  });

  it('lanterna expõe o estado', async () => {
    await montar({}, { acesa: true });
    const botao = screen.getByRole('button', { name: /lanterna/i });
    expect(botao.props.accessibilityState).toEqual({ checked: true });
  });
});
