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
  celular: { bateria?: number | null; internet?: 'wifi' | 'dados' | 'nenhuma' | null; sinal?: number | null } = {},
  lanterna: { disponivel?: boolean; acesa?: boolean } = {},
) {
  mock(useEstadoCelular).mockReturnValue({ bateria: null, internet: null, sinal: null, ...celular });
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
});
