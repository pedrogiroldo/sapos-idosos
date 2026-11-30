import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';

import ChamadaResumo from '../app/chamada-resumo';
import { aoMudarChamada, atender, estadoChamada, recusar } from '../modules/protecao-android';

jest.mock('../modules/protecao-android', () => ({
  aoMudarChamada: jest.fn(),
  estadoChamada: jest.fn(),
  atender: jest.fn(),
  recusar: jest.fn(),
}));
jest.mock('expo-router', () => ({
  router: { replace: jest.fn() },
  useLocalSearchParams: jest.fn(),
}));
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));

const estado = estadoChamada as jest.Mock;
const ouvir = aoMudarChamada as jest.Mock;
const params = useLocalSearchParams as jest.Mock;
const replace = router.replace as jest.Mock;
const remove = jest.fn();
let ouvinte: (e: unknown) => void;

const FRASE = 'Ana, da clínica, quer confirmar sua consulta.';

beforeEach(() => {
  jest.clearAllMocks();
  estado.mockReturnValue({ ativa: true, recebendo: true, numero: null, mudo: false, vivaVoz: false, cuidado: false });
  params.mockReturnValue({ frase: FRASE, cuidado: 'false', numero: '+5511988880001' });
  ouvir.mockImplementation((fn) => {
    ouvinte = fn;
    return { remove };
  });
});

describe('resumo da assistente', () => {
  it('mostra título, frase, número e Atender antes de Não atender', async () => {
    await render(<ChamadaResumo />);
    expect(screen.getByText('A assistente atendeu')).toBeTruthy();
    expect(screen.getByText(FRASE)).toBeTruthy();
    expect(screen.getByText('(11) 98888-0001')).toBeTruthy();
    const textos = screen.getAllByText(/^(Atender|Não atender)$/).map((t) => t.props.children);
    expect(textos).toEqual(['Atender', 'Não atender']);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('success');
  });

  it('Atender chama atender e vai para /chamada', async () => {
    await render(<ChamadaResumo />);
    await fireEvent.press(screen.getByText('Atender'));
    expect(atender).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith('/chamada');
  });

  it('Não atender chama recusar e vai para /inicio', async () => {
    await render(<ChamadaResumo />);
    await fireEvent.press(screen.getByText('Não atender'));
    expect(recusar).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith('/inicio');
  });

  it('cuidado: título de alerta, aviso e Não atender antes de Atender', async () => {
    params.mockReturnValue({ frase: FRASE, cuidado: 'true', numero: '+5511988880001' });
    await render(<ChamadaResumo />);
    expect(screen.getByText('Atenda com cuidado')).toBeTruthy();
    expect(screen.getByText('Não passe senha nem código.')).toBeTruthy();
    const textos = screen.getAllByText(/^(Atender|Não atender)$/).map((t) => t.props.children);
    expect(textos).toEqual(['Não atender', 'Atender']);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('warning');
  });

  it('sem frase mostra o texto padrão', async () => {
    params.mockReturnValue({ cuidado: 'false' });
    await render(<ChamadaResumo />);
    expect(screen.getByText('A assistente filtrou esta ligação.')).toBeTruthy();
    expect(screen.getByText('Número oculto')).toBeTruthy();
  });

  it('quem ligou desistiu: volta para /inicio', async () => {
    await render(<ChamadaResumo />);
    await act(async () => ouvinte({ ativa: false, recebendo: false, numero: null, mudo: false, vivaVoz: false, cuidado: false }));
    expect(replace).toHaveBeenCalledWith('/inicio');
  });

  it('para de ouvir ao sair', async () => {
    const { unmount } = await render(<ChamadaResumo />);
    await unmount();
    expect(remove).toHaveBeenCalled();
  });

  it('aberta sem ligação ativa: volta para /inicio', async () => {
    estado.mockReturnValue({ ativa: false, recebendo: false, numero: null, mudo: false, vivaVoz: false, cuidado: false });
    await render(<ChamadaResumo />);
    expect(replace).toHaveBeenCalledWith('/inicio');
  });
});
