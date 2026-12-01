import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import Emergencia from '../app/emergencia';
import * as nativo from '../modules/protecao-android';
import { lerConfigLocal } from '../src/configLocal';
import { ligar } from '../src/ligar';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn() },
  useFocusEffect: (f: () => void) => {
    const { useEffect } = jest.requireActual('react');
    useEffect(f, [f]);
  },
}));
jest.mock('../modules/protecao-android', () => ({ enfileirarEvento: jest.fn() }));
jest.mock('../src/configLocal', () => ({ lerConfigLocal: jest.fn() }));
jest.mock('../src/ligar', () => ({ ligar: jest.fn() }));

const mock = (f: unknown) => f as jest.Mock;

const ANA = {
  id: 'c-ana',
  nome: 'Ana',
  parentesco: 'Filha',
  telefone: '+5511987654321',
  cor: 'fnLigar',
  ajuda: true,
};
const CARLOS = { ...ANA, id: 'c-carlos', nome: 'Carlos', parentesco: 'Filho', telefone: '+5511912345678', ajuda: false };

const comContatos = (contatos: unknown[]) =>
  mock(lerConfigLocal).mockResolvedValue({
    versao: 1,
    regraLigacoes: 'avisar',
    numerosExtras: [],
    funcoes: [],
    contatos,
  });

beforeEach(() => {
  jest.clearAllMocks();
  comContatos([ANA, CARLOS]);
  mock(ligar).mockResolvedValue(undefined);
});

describe('Emergência', () => {
  it('mostra o contato de ajuda e os números de emergência, sem quem não é de ajuda', async () => {
    await render(<Emergencia />);
    expect(await screen.findByText('Ana')).toBeTruthy();
    expect(screen.getByText('Filha · cuida de você')).toBeTruthy();
    expect(screen.queryByText('Carlos')).toBeNull();
    for (const t of ['SAMU', 'Ambulância', '192', 'Bombeiros', 'Fogo e resgate', '193', 'Polícia', 'Roubo e violência', '190']) {
      expect(screen.getByText(t)).toBeTruthy();
    }
    expect(screen.queryByText(/Peça para a família/)).toBeNull();
  });

  it('sem contato de ajuda, pede para a família colocar', async () => {
    comContatos([CARLOS]);
    await render(<Emergencia />);
    expect(await screen.findByText('Peça para a família colocar o contato de quem cuida de você.')).toBeTruthy();
    expect(screen.getByText('SAMU')).toBeTruthy();
  });

  it('sem configuração da família, também pede', async () => {
    mock(lerConfigLocal).mockResolvedValue(null);
    await render(<Emergencia />);
    expect(await screen.findByText('Peça para a família colocar o contato de quem cuida de você.')).toBeTruthy();
  });

  it('SAMU pede confirmação antes de ligar e "Não, voltar" volta à lista sem ligar', async () => {
    await render(<Emergencia />);
    await fireEvent.press(await screen.findByRole('button', { name: /SAMU/ }));
    expect(screen.getByText('Ligar para o SAMU?')).toBeTruthy();
    expect(screen.getByText('Ambulância · 192')).toBeTruthy();
    expect(ligar).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Não, voltar'));
    expect(screen.getByText('Números de emergência')).toBeTruthy();
    expect(ligar).not.toHaveBeenCalled();
  });

  it.each([
    ['SAMU', '192'],
    ['Bombeiros', '193'],
    ['Polícia', '190'],
  ])('"Sim, ligar" no %s liga para %s, sem evento de ajuda', async (nome, numero) => {
    await render(<Emergencia />);
    await fireEvent.press(await screen.findByRole('button', { name: new RegExp(nome) }));
    await fireEvent.press(screen.getByText('Sim, ligar'));
    expect(ligar).toHaveBeenCalledWith(numero);
    expect(nativo.enfileirarEvento).not.toHaveBeenCalled();
  });

  it('ligar para o responsável confirma, liga e avisa a família (pedido_ajuda)', async () => {
    await render(<Emergencia />);
    await fireEvent.press(await screen.findByRole('button', { name: /Ana/ }));
    expect(screen.getByText('Ligar para Ana?')).toBeTruthy();
    expect(screen.getByText('Filha · (11) 98765-4321')).toBeTruthy();
    await fireEvent.press(screen.getByText('Sim, ligar'));
    expect(ligar).toHaveBeenCalledWith('+5511987654321');
    expect(nativo.enfileirarEvento).toHaveBeenCalledWith(
      expect.objectContaining({ tipo: 'pedido_ajuda', dados: { contatoId: 'c-ana' } }),
    );
  });

  it('se a ligação falha, avisa e continua na confirmação', async () => {
    mock(ligar).mockRejectedValue(new Error('sem discador'));
    await render(<Emergencia />);
    await fireEvent.press(await screen.findByRole('button', { name: /Polícia/ }));
    await act(async () => {
      fireEvent.press(screen.getByText('Sim, ligar'));
    });
    await waitFor(() => expect(screen.getByText('Não deu para ligar. Tente de novo.')).toBeTruthy());
    expect(screen.getByText('Ligar para a Polícia?')).toBeTruthy();
  });

  it('Voltar sai da tela', async () => {
    await render(<Emergencia />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Voltar' }));
    expect(router.back).toHaveBeenCalled();
  });
});
