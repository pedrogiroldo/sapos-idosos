import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AppState, BackHandler, Linking, PermissionsAndroid, StyleSheet } from 'react-native';

import Inicio from '../app/inicio';
import { atalhos } from '../src/atalhos';
import { reiniciarEstadoDaExecucao } from '../src/estadoPermissoes';
import * as nativo from '../modules/protecao-android';

const mockRedirect = jest.fn();
// Controla se /inicio está em foco: em foco, o efeito roda (e limpa ao sair de foco).
let mockEmFoco = true;
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  useFocusEffect: (efeito: () => void | (() => void)) => {
    const { useEffect } = jest.requireActual('react');
    useEffect(() => (mockEmFoco ? efeito() : undefined), [efeito]);
  },
  Redirect: ({ href }: { href: string }) => {
    mockRedirect(href);
    return null;
  },
}));
jest.mock('expo-intent-launcher', () => ({ startActivityAsync: jest.fn() }));
jest.mock('../modules/protecao-android', () => ({
  ehTelaInicialPadrao: jest.fn(),
  temPapelTriagem: jest.fn(),
  podeAvisar: jest.fn(),
  abrirEscolhaTelaInicial: jest.fn(),
  pedirPapelTriagem: jest.fn(),
  abrirApp: jest.fn(),
  estadoBloqueio: jest.fn(() => ({ bloqueado: false, motivo: null, frase: null })),
  liberar: jest.fn(),
  leitorAtivo: jest.fn(),
  temTotp: jest.fn(),
}));

const mock = (f: unknown) => f as jest.Mock;

function tudoConcedido(concedido: boolean) {
  mock(nativo.ehTelaInicialPadrao).mockReturnValue(concedido);
  mock(nativo.temPapelTriagem).mockReturnValue(concedido);
  mock(nativo.podeAvisar).mockReturnValue(concedido);
  mock(nativo.leitorAtivo).mockReturnValue(concedido);
  mock(nativo.temTotp).mockReturnValue(concedido);
  jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(concedido);
}

beforeEach(() => {
  jest.clearAllMocks();
  reiniciarEstadoDaExecucao();
  mockEmFoco = true;
  jest.useFakeTimers({ now: new Date(2026, 10, 19, 14, 30), advanceTimers: true });
  tudoConcedido(true);
  mock(nativo.estadoBloqueio).mockReturnValue({ bloqueado: false, motivo: null, frase: null });
});
afterEach(() => jest.useRealTimers());

describe('tela inicial', () => {
  it('mostra relógio, data, selo e os 4 atalhos, sem o botão "Isso é golpe?"', async () => {
    await render(<Inicio />);
    expect(await screen.findByText('14:30')).toBeTruthy();
    expect(screen.getByText('Quinta-feira, 19 de novembro')).toBeTruthy();
    expect(screen.getByText('Protegida')).toBeTruthy();
    for (const rotulo of ['Ligar', 'WhatsApp', 'Câmera', 'Fotos']) {
      expect(screen.getByText(rotulo)).toBeTruthy();
    }
    expect(screen.queryByText('Isso é golpe?')).toBeNull();
  });

  it('atualiza o relógio a cada minuto', async () => {
    await render(<Inicio />);
    await screen.findByText('14:30');
    await act(async () => {
      jest.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('14:31')).toBeTruthy();
  });

  it('alinha a primeira batida ao próximo minuto', async () => {
    jest.setSystemTime(new Date(2026, 10, 19, 14, 30, 45));
    await render(<Inicio />);
    await screen.findByText('14:30');
    await act(async () => {
      jest.advanceTimersByTime(14_000);
    });
    expect(screen.getByText('14:30')).toBeTruthy();
    await act(async () => {
      jest.advanceTimersByTime(1_000);
    });
    expect(screen.getByText('14:31')).toBeTruthy();
  });

  it('"voltar" não sai: o handler registrado devolve true', async () => {
    const add = jest.spyOn(BackHandler, 'addEventListener');
    await render(<Inicio />);
    await screen.findByText('14:30');
    const chamada = add.mock.calls.find(([evento]) => evento === 'hardwareBackPress');
    expect((chamada![1] as () => boolean)()).toBe(true);
  });

  it('"voltar" só fica preso enquanto /inicio está em foco', async () => {
    mockEmFoco = false;
    const add = jest.spyOn(BackHandler, 'addEventListener');
    await render(<Inicio />);
    await screen.findByText('14:30');
    expect(add.mock.calls.some(([evento]) => evento === 'hardwareBackPress')).toBe(false);
  });

  it('ao sair da tela, solta o "voltar"', async () => {
    const remove = jest.fn();
    jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove });
    const tela = await render(<Inicio />);
    await screen.findByText('14:30');
    await tela.unmount();
    expect(remove).toHaveBeenCalled();
  });

  it('toque longo no relógio abre o painel de demo', async () => {
    await render(<Inicio />);
    await fireEvent(await screen.findByText('14:30'), 'longPress');
    expect(router.push).toHaveBeenCalledWith('/demo');
  });

  it('toque no atalho abre o app correspondente', async () => {
    const abrir = jest.spyOn(Linking, 'openURL').mockResolvedValue();
    await render(<Inicio />);
    await fireEvent.press(await screen.findByText('Ligar'));
    expect(abrir).toHaveBeenCalledWith('tel:');
  });

  it('com permissão pendente, redireciona só na primeira visita da execução', async () => {
    tudoConcedido(false);
    const primeira = await render(<Inicio />);
    await waitFor(() => expect(mockRedirect).toHaveBeenCalledWith('/primeira-execucao'));
    expect(screen.queryByText('WhatsApp')).toBeNull();

    mockRedirect.mockClear();
    await primeira.unmount();
    await render(<Inicio />);
    expect(await screen.findByText('WhatsApp')).toBeTruthy();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it('depois da primeira visita, mostra o aviso "Falta ativar a proteção" que abre a configuração', async () => {
    tudoConcedido(true);
    const primeira = await render(<Inicio />);
    await screen.findByText('WhatsApp');
    expect(screen.queryByText('Falta ativar a proteção')).toBeNull();
    await primeira.unmount();

    tudoConcedido(false);
    await render(<Inicio />);
    const aviso = await screen.findByRole('button', { name: 'Falta ativar a proteção' });
    expect(StyleSheet.flatten(aviso.props.style).minHeight).toBeGreaterThanOrEqual(64);
    await fireEvent.press(aviso);
    expect(router.push).toHaveBeenCalledWith('/primeira-execucao');
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it('relê as permissões ao voltar ao app e mostra o aviso, sem redirecionar', async () => {
    // A tela inicial ouve o AppState em mais de um lugar (permissões e bloqueio): chama todos.
    const ouvintes: ((estado: string) => void)[] = [];
    const aoMudar = (estado: string) => ouvintes.forEach((f) => f(estado));
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, f) => {
      ouvintes.push(f as (estado: string) => void);
      return { remove: jest.fn() };
    });
    await render(<Inicio />);
    await screen.findByText('WhatsApp');
    tudoConcedido(false);
    await act(async () => aoMudar('active'));
    expect(await screen.findByText('Falta ativar a proteção')).toBeTruthy();
    expect(mockRedirect).not.toHaveBeenCalled();
  });
});

describe('atalhos', () => {
  const abrirAtalho = (id: string) => atalhos.find((a) => a.id === id)!.abrir();

  it('WhatsApp abre o app pelo pacote quando instalado', async () => {
    mock(nativo.abrirApp).mockReturnValue(true);
    const abrir = jest.spyOn(Linking, 'openURL').mockResolvedValue();
    await abrirAtalho('whatsapp');
    expect(nativo.abrirApp).toHaveBeenCalledWith('com.whatsapp');
    expect(abrir).not.toHaveBeenCalled();
  });

  it('WhatsApp abre a Play Store quando não instalado', async () => {
    mock(nativo.abrirApp).mockReturnValue(false);
    const abrir = jest.spyOn(Linking, 'openURL').mockResolvedValue();
    await abrirAtalho('whatsapp');
    expect(abrir).toHaveBeenCalledWith('market://details?id=com.whatsapp');
  });

  it('Câmera e Fotos usam intents', async () => {
    const { startActivityAsync } = jest.requireMock('expo-intent-launcher');
    await abrirAtalho('camera');
    expect(startActivityAsync).toHaveBeenCalledWith('android.media.action.STILL_IMAGE_CAMERA');
    await abrirAtalho('fotos');
    expect(startActivityAsync).toHaveBeenCalledWith('android.intent.action.MAIN', {
      category: 'android.intent.category.APP_GALLERY',
    });
  });

  it('bloqueado: o quadro aparece na tela inicial, sem o WhatsApp e com os outros atalhos', async () => {
    mock(nativo.estadoBloqueio).mockReturnValue({ bloqueado: true, motivo: 'Número novo pedindo dinheiro', frase: 'Não faça o Pix.' });
    await render(<Inicio />);
    expect(await screen.findByText('WhatsApp, Facebook e SMS estão pausados.')).toBeTruthy();
    expect(screen.getByText('Número novo pedindo dinheiro')).toBeTruthy();
    expect(screen.queryByText('WhatsApp')).toBeNull();
    for (const atalho of ['Ligar', 'Câmera', 'Fotos']) expect(screen.getByText(atalho)).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('liberar some com o quadro e devolve o WhatsApp', async () => {
    mock(nativo.estadoBloqueio).mockReturnValue({ bloqueado: true, motivo: 'm', frase: 'f' });
    mock(nativo.liberar).mockReturnValue('liberado');
    await render(<Inicio />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Responsável: liberar' }));
    await fireEvent.changeText(screen.getByLabelText('Código de 6 números'), '123456');
    mock(nativo.estadoBloqueio).mockReturnValue({ bloqueado: false, motivo: null, frase: null });
    await fireEvent.press(screen.getByRole('button', { name: 'Liberar' }));
    expect(await screen.findByText('WhatsApp')).toBeTruthy();
    expect(screen.queryByText('WhatsApp, Facebook e SMS estão pausados.')).toBeNull();
  });

  it('o bloqueio que começa com o app em segundo plano aparece ao voltar para a tela inicial', async () => {
    // A tela inicial ouve o AppState em mais de um lugar (permissões e bloqueio): chama todos.
    const ouvintes: ((estado: string) => void)[] = [];
    const aoMudar = (estado: string) => ouvintes.forEach((f) => f(estado));
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, f) => {
      ouvintes.push(f as (estado: string) => void);
      return { remove: jest.fn() };
    });
    await render(<Inicio />);
    await screen.findByText('WhatsApp');
    mock(nativo.estadoBloqueio).mockReturnValue({ bloqueado: true, motivo: 'm', frase: 'f' });
    await act(async () => aoMudar('active'));
    expect(await screen.findByText('WhatsApp, Facebook e SMS estão pausados.')).toBeTruthy();
  });

  it('livre: com o WhatsApp e sem o quadro', async () => {
    await render(<Inicio />);
    expect(await screen.findByText('WhatsApp')).toBeTruthy();
    expect(screen.queryByText('WhatsApp, Facebook e SMS estão pausados.')).toBeNull();
  });

  it('a tela inicial rola: o conteúdo não fica preso à altura da tela (sem flex: 1)', async () => {
    mock(nativo.estadoBloqueio).mockReturnValue({ bloqueado: true, motivo: 'm', frase: 'f' });
    await render(<Inicio />);
    await screen.findByText('WhatsApp, Facebook e SMS estão pausados.');
    const rolagem = screen.getByTestId('tela-inicial');
    const conteudo = StyleSheet.flatten(rolagem.props.contentContainerStyle);
    expect(conteudo.flex).toBeUndefined();
    expect(conteudo.flexGrow).toBe(1);
  });
});
