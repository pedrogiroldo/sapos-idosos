import { fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import Ligar from '../app/ligar';
import { ligar } from '../src/ligar';
import * as nativo from '../modules/protecao-android';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), dismissTo: jest.fn(), back: jest.fn() },
  useLocalSearchParams: jest.fn(),
  useFocusEffect: (efeito: () => void | (() => void)) => {
    const { useEffect } = jest.requireActual('react');
    useEffect(() => efeito(), [efeito]);
  },
}));
jest.mock('../modules/protecao-android', () => ({
  contatos: jest.fn(),
  ehTelefonePadrao: jest.fn(),
  cancelarAvisoPerdidas: jest.fn(),
}));
jest.mock('../src/ligar', () => ({ ligar: jest.fn() }));

const mock = (f: unknown) => f as jest.Mock;
const ana = { id: '1', nome: 'Ana', numero: '+5511987654321', relacao: 'Filha' };

function abrir(numero: string) {
  mock(useLocalSearchParams).mockReturnValue({ numero });
  return render(<Ligar />);
}

beforeEach(() => {
  jest.clearAllMocks();
  mock(nativo.contatos).mockReturnValue([ana]);
  mock(ligar).mockResolvedValue(undefined);
  mock(nativo.ehTelefonePadrao).mockReturnValue(false);
});

describe('confirmação antes de ligar', () => {
  it('número de contato mostra nome, relação e botões', async () => {
    await abrir('+5511987654321');
    expect(screen.getByText('Ligar para Ana?')).toBeTruthy();
    expect(screen.getByText('Filha · (11) 98765-4321')).toBeTruthy();
    expect(screen.getByText('Sim, ligar')).toBeTruthy();
    expect(screen.getByText('Não, voltar')).toBeTruthy();
  });

  it('número fora da lista mostra o número formatado', async () => {
    await abrir('11955554444');
    expect(screen.getByText('Ligar para (11) 95555-4444?')).toBeTruthy();
    expect(screen.getByText('Não está nos seus contatos')).toBeTruthy();
  });

  it('Sim, ligar chama ligar uma vez e mostra Chamando', async () => {
    await abrir('+5511987654321');
    await fireEvent.press(screen.getByText('Sim, ligar'));
    expect(ligar).toHaveBeenCalledTimes(1);
    expect(ligar).toHaveBeenCalledWith('+5511987654321');
    expect(screen.getByText('Chamando a Ana…')).toBeTruthy();
    expect(screen.getByText('Voltar aos contatos')).toBeTruthy();
  });

  it('emergência liga com os dígitos como vieram', async () => {
    await abrir('190');
    expect(screen.getByText('Ligar para 190?')).toBeTruthy();
    await fireEvent.press(screen.getByText('Sim, ligar'));
    expect(ligar).toHaveBeenCalledWith('190');
  });

  it('com o papel de Telefone, Sim, ligar vai aos contatos e não mostra Chamando', async () => {
    mock(nativo.ehTelefonePadrao).mockReturnValue(true);
    await abrir('+5511987654321');
    await fireEvent.press(screen.getByText('Sim, ligar'));
    expect(ligar).toHaveBeenCalledWith('+5511987654321');
    expect(router.dismissTo).toHaveBeenCalledWith('/contatos');
    expect(screen.queryByText(/Chamando/)).toBeNull();
  });

  it('com o papel, ligar rejeitando mostra a falha, sem Chamando nem dismissTo', async () => {
    mock(nativo.ehTelefonePadrao).mockReturnValue(true);
    mock(ligar).mockRejectedValueOnce(new Error('nao-ligou'));
    await abrir('+5511987654321');
    await fireEvent.press(screen.getByText('Sim, ligar'));
    expect(screen.getByText('Não deu para ligar. Tente de novo.')).toBeTruthy();
    expect(screen.queryByText(/Chamando/)).toBeNull();
    expect(router.dismissTo).not.toHaveBeenCalled();
  });

  it('Não, voltar volta', async () => {
    await abrir('+5511987654321');
    await fireEvent.press(screen.getByText('Não, voltar'));
    expect(router.back).toHaveBeenCalled();
  });

  it('dois toques rápidos ligam só uma vez', async () => {
    await abrir('+5511987654321');
    const sim = screen.getByText('Sim, ligar');
    await fireEvent.press(sim);
    await fireEvent.press(sim);
    expect(ligar).toHaveBeenCalledTimes(1);
  });

  it('Voltar aos contatos leva à lista', async () => {
    await abrir('+5511987654321');
    await fireEvent.press(screen.getByText('Sim, ligar'));
    await fireEvent.press(screen.getByText('Voltar aos contatos'));
    expect(router.dismissTo).toHaveBeenCalledWith('/contatos');
  });

  it('se ligar falhar, a tela não quebra e volta à confirmação para tentar de novo', async () => {
    mock(ligar).mockRejectedValueOnce(new Error('discador falhou'));
    await abrir('+5511987654321');
    await fireEvent.press(screen.getByText('Sim, ligar'));
    expect(screen.getByText('Ligar para Ana?')).toBeTruthy();
    expect(screen.getByText('Não deu para ligar. Tente de novo.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Sim, ligar'));
    expect(ligar).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Chamando a Ana…')).toBeTruthy();
  });

  it('0800 não vira celular: mostra e liga como veio', async () => {
    await abrir('08001234567');
    expect(screen.getByText('Ligar para 08001234567?')).toBeTruthy();
    await fireEvent.press(screen.getByText('Sim, ligar'));
    expect(ligar).toHaveBeenCalledWith('08001234567');
  });

  it('código com * e # liga como veio', async () => {
    await abrir('*1234567890#');
    await fireEvent.press(screen.getByText('Sim, ligar'));
    expect(ligar).toHaveBeenCalledWith('*1234567890#');
  });

  it('abrir a tela cancela o aviso de ligação perdida uma vez', async () => {
    await abrir('+5511987654321');
    expect(nativo.cancelarAvisoPerdidas).toHaveBeenCalledTimes(1);
  });

  it('se cancelar o aviso falhar, a tela abre normalmente', async () => {
    mock(nativo.cancelarAvisoPerdidas).mockImplementationOnce(() => {
      throw new Error('modulo-indisponivel');
    });
    await abrir('+5511987654321');
    expect(nativo.cancelarAvisoPerdidas).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Ligar para Ana?')).toBeTruthy();
    expect(screen.getByText('Sim, ligar')).toBeTruthy();
  });

  it('sem número na rota volta sem oferecer ligar', async () => {
    await abrir('');
    expect(screen.queryByText('Sim, ligar')).toBeNull();
    expect(router.back).toHaveBeenCalled();
  });
});
