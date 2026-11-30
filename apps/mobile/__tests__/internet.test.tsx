import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AppState } from 'react-native';

import Internet from '../app/internet';
import * as nativo from '../modules/protecao-android';
import { useEstadoCelular } from '../src/estadoCelular';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useFocusEffect: (f: () => void) => require('react').useEffect(f, [f]),
}));
jest.mock('../modules/protecao-android', () => ({
  redeAtual: jest.fn(),
  dadosMoveis: jest.fn(),
  abrirInternetDoChip: jest.fn(),
}));
jest.mock('../src/estadoCelular', () => ({ useEstadoCelular: jest.fn() }));

const mock = (f: unknown) => f as jest.Mock;

async function montar({
  internet = 'wifi' as 'wifi' | 'dados' | 'nenhuma' | null,
  rede = 'Casa' as string | null,
  chip = 'desligada' as string | null,
} = {}) {
  mock(useEstadoCelular).mockReturnValue({ bateria: 80, carregando: false, internet, sinal: 3 });
  mock(nativo.redeAtual).mockReturnValue(rede);
  mock(nativo.dadosMoveis).mockReturnValue(chip);
  await render(<Internet />);
}

beforeEach(() => jest.clearAllMocks());

describe('Internet', () => {
  it.each([
    ['wifi', 'Você está com internet pelo Wi-Fi.'],
    ['dados', 'Você está com internet pelo chip.'],
    ['nenhuma', 'Você está sem internet. Escolha um jeito de ligar.'],
  ] as const)('resumo com internet %p', async (internet, frase) => {
    await montar({ internet });
    expect(screen.getByText(frase)).toBeTruthy();
  });

  it('Wi-Fi mostra a rede ligada e abre Escolha a internet', async () => {
    await montar({ internet: 'wifi', rede: 'Casa da Ana' });
    expect(screen.getByText('Ligado em: Casa da Ana')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: /Wi-Fi/ }));
    expect(router.push).toHaveBeenCalledWith('/wifi');
  });

  it('Wi-Fi sem rede pede para escolher', async () => {
    await montar({ internet: 'dados', rede: null });
    expect(screen.getByText('Sem rede. Toque para escolher')).toBeTruthy();
  });

  it.each([
    ['ligada', 'Ligada'],
    ['desligada', 'Desligada'],
  ])('chip %p mostra a etiqueta', async (chip, etiqueta) => {
    await montar({ chip });
    expect(screen.getByText(etiqueta)).toBeTruthy();
  });

  it('tocar no chip abre a janelinha do Android e relê o estado ao fechar', async () => {
    await montar({ chip: 'desligada' });
    mock(nativo.abrirInternetDoChip).mockResolvedValue(true);
    mock(nativo.dadosMoveis).mockReturnValue('ligada');
    await fireEvent.press(screen.getByRole('button', { name: /Internet do chip/ }));
    expect(nativo.abrirInternetDoChip).toHaveBeenCalled();
    expect(await screen.findByText('Ligada')).toBeTruthy();
  });

  it('se a janelinha não abrir, avisa', async () => {
    await montar();
    mock(nativo.abrirInternetDoChip).mockResolvedValue(false);
    await fireEvent.press(screen.getByRole('button', { name: /Internet do chip/ }));
    await act(async () => undefined);
    expect(router.push).toHaveBeenCalledWith({ pathname: '/nao-abriu', params: { app: 'a internet do chip' } });
  });

  it('sem chip não abre nada', async () => {
    await montar({ chip: 'semChip' });
    expect(screen.getByText('Sem chip no celular')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Internet do chip/ })).toBeNull();
  });

  it('relê o chip quando o app volta ao primeiro plano', async () => {
    const ouvintes: ((estado: string) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, f) => {
      ouvintes.push(f as (estado: string) => void);
      return { remove: jest.fn() };
    });
    await montar({ chip: 'desligada' });
    mock(nativo.dadosMoveis).mockReturnValue('ligada');
    await act(async () => ouvintes.forEach((f) => f('active')));
    expect(await screen.findByText('Ligada')).toBeTruthy();
  });

  it('se o nativo falhar, a tela não quebra', async () => {
    mock(useEstadoCelular).mockReturnValue({ bateria: 80, carregando: false, internet: null, sinal: 3 });
    mock(nativo.redeAtual).mockImplementation(() => {
      throw new Error('x');
    });
    mock(nativo.dadosMoveis).mockImplementation(() => {
      throw new Error('x');
    });
    await render(<Internet />);
    expect(screen.getByText('Internet do chip')).toBeTruthy();
    expect(screen.getByText('Não deu para ver agora')).toBeTruthy();
  });
});
