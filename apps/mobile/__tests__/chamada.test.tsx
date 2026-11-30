import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import Chamada from '../app/chamada';
import {
  alternarMudo,
  alternarVivaVoz,
  aoMudarChamada,
  atender,
  desligar,
  enviarTecla,
  estadoChamada,
  recusar,
} from '../modules/protecao-android';

jest.mock('../modules/protecao-android', () => ({
  estadoChamada: jest.fn(),
  aoMudarChamada: jest.fn(),
  atender: jest.fn(),
  recusar: jest.fn(),
  desligar: jest.fn(),
  alternarMudo: jest.fn(),
  alternarVivaVoz: jest.fn(),
  enviarTecla: jest.fn(),
}));
jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));

const estado = estadoChamada as jest.Mock;
const ouvir = aoMudarChamada as jest.Mock;
const replace = router.replace as jest.Mock;

const base = { ativa: true, recebendo: false, numero: '+5511988880001', mudo: false, vivaVoz: false, cuidado: false };
let ouvinte: (e: typeof base) => void;
const remove = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  estado.mockReturnValue({ ...base, recebendo: true });
  ouvir.mockImplementation((fn) => {
    ouvinte = fn;
    return { remove };
  });
});

describe('tela de chamada', () => {
  it('recebendo: mostra o número, "Atender" e "Não atender"', async () => {
    await render(<Chamada />);
    expect(screen.getByText('(11) 98888-0001')).toBeTruthy();
    expect(screen.getByText('Atender')).toBeTruthy();
    expect(screen.getByText('Não atender')).toBeTruthy();
  });

  it('"Atender" chama atender e "Não atender" chama recusar', async () => {
    await render(<Chamada />);
    await fireEvent.press(screen.getByText('Atender'));
    expect(atender).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByText('Não atender'));
    expect(recusar).toHaveBeenCalledTimes(1);
  });

  it('com cuidado: avisa e põe "Não atender" antes de "Atender"', async () => {
    estado.mockReturnValue({ ...base, recebendo: true, cuidado: true });
    await render(<Chamada />);
    expect(screen.getByText('Atenda com cuidado')).toBeTruthy();
    expect(screen.getByText('Não passe senha nem código.')).toBeTruthy();
    const botoes = screen.getAllByRole('button');
    expect(botoes[0]).toHaveTextContent('Não atender');
    expect(botoes[1]).toHaveTextContent('Atender');
  });

  it('sem cuidado não mostra o aviso', async () => {
    await render(<Chamada />);
    expect(screen.queryByText('Atenda com cuidado')).toBeNull();
  });

  it('número oculto', async () => {
    estado.mockReturnValue({ ...base, recebendo: true, numero: null });
    await render(<Chamada />);
    expect(screen.getByText('Número oculto')).toBeTruthy();
  });

  it('em andamento: mostra os controles', async () => {
    estado.mockReturnValue(base);
    await render(<Chamada />);
    for (const t of ['Desligar', 'Viva-voz', 'Mudo', 'Teclado']) expect(screen.getByText(t)).toBeTruthy();
    expect(screen.queryByText('Atender')).toBeNull();
  });

  it('"Desligar", "Mudo" e "Viva-voz" chamam o nativo', async () => {
    estado.mockReturnValue(base);
    await render(<Chamada />);
    await fireEvent.press(screen.getByText('Mudo'));
    expect(alternarMudo).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByText('Viva-voz'));
    expect(alternarVivaVoz).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByText('Desligar'));
    expect(desligar).toHaveBeenCalledTimes(1);
  });

  it('segue o estado vindo do evento', async () => {
    await render(<Chamada />);
    await act(async () => ouvinte(base));
    expect(screen.getByText('Desligar')).toBeTruthy();
    expect(screen.queryByText('Atender')).toBeNull();
  });

  it('volta ao início quando a chamada termina', async () => {
    await render(<Chamada />);
    expect(replace).not.toHaveBeenCalled();
    await act(async () => ouvinte({ ...base, ativa: false }));
    expect(replace).toHaveBeenCalledWith('/inicio');
  });

  it('"Teclado" mostra 12 teclas e envia o dígito', async () => {
    estado.mockReturnValue(base);
    await render(<Chamada />);
    await fireEvent.press(screen.getByText('Teclado'));
    for (const t of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'])
      expect(screen.getByText(t)).toBeTruthy();
    await fireEvent.press(screen.getByText('5'));
    expect(enviarTecla).toHaveBeenCalledWith('5');
  });

  it('com o teclado aberto, "Desligar" continua na tela e desliga', async () => {
    estado.mockReturnValue(base);
    await render(<Chamada />);
    await fireEvent.press(screen.getByText('Teclado'));
    await fireEvent.press(screen.getByText('Desligar'));
    expect(desligar).toHaveBeenCalledTimes(1);
  });

  it('relê o estado depois de assinar, para não perder um evento', async () => {
    estado.mockReset();
    estado.mockReturnValueOnce({ ...base, recebendo: true }).mockReturnValue(base);
    await render(<Chamada />);
    expect(screen.getByText('Desligar')).toBeTruthy();
    expect(screen.queryByText('Atender')).toBeNull();
  });

  it('para de ouvir ao sair', async () => {
    const { unmount } = await render(<Chamada />);
    await unmount();
    expect(remove).toHaveBeenCalled();
  });
});
