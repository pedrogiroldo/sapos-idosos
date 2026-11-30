import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AppState, BackHandler, PermissionsAndroid, StyleSheet, useColorScheme } from 'react-native';

import Inicio from '../app/inicio';
import { useEstadoCelular } from '../src/estadoCelular';
import { consumirPrimeiraVisita, reiniciarEstadoDaExecucao } from '../src/estadoPermissoes';
import { reiniciarLanterna } from '../src/lanterna';
import { marcarRestaurado, reiniciarRestaurado } from '../src/vigia';
import { lerModo, lerPareado } from '../src/modo';
import { assinarConfig, lerConfigLocal } from '../src/configLocal';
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
  ehTelefonePadrao: jest.fn(),
  pedirPapelTelefone: jest.fn(),
  podeAvisar: jest.fn(),
  abrirEscolhaTelaInicial: jest.fn(),
  pedirPapelTriagem: jest.fn(),
  abrirApp: jest.fn(),
  lanternaDisponivel: jest.fn(),
  definirLanterna: jest.fn(),
  nivelSinal: jest.fn(),
  estadoVigia: jest.fn(),
  estadoBloqueio: jest.fn(),
  liberar: jest.fn(),
  leitorAtivo: jest.fn(),
  temTotp: jest.fn(),
  abrirConfiguracaoAcessibilidade: jest.fn(),
  perdidaDeContato: jest.fn(),
}));
jest.mock('../src/modo', () => ({ lerModo: jest.fn(), lerPareado: jest.fn() }));
jest.mock('../src/configLocal', () => ({ lerConfigLocal: jest.fn(), assinarConfig: jest.fn() }));
jest.mock('../src/estadoCelular', () => ({
  BATERIA_FRACA: 15,
  useEstadoCelular: jest.fn(),
}));
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: jest.fn(() => 'light'),
}));

const mock = (f: unknown) => f as jest.Mock;

function tudoConcedido(concedido: boolean) {
  mock(nativo.ehTelaInicialPadrao).mockReturnValue(concedido);
  mock(nativo.ehTelefonePadrao).mockReturnValue(concedido);
  mock(nativo.temPapelTriagem).mockReturnValue(concedido);
  mock(nativo.podeAvisar).mockReturnValue(concedido);
  mock(nativo.leitorAtivo).mockReturnValue(concedido);
  mock(nativo.temTotp).mockReturnValue(concedido);
  jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(concedido);
}

beforeEach(() => {
  jest.clearAllMocks();
  reiniciarEstadoDaExecucao();
  reiniciarLanterna();
  mock(nativo.lanternaDisponivel).mockReturnValue(true);
  mock(useEstadoCelular).mockReturnValue({ bateria: 80, carregando: false, internet: 'wifi', sinal: 3 });
  mock(nativo.perdidaDeContato).mockReturnValue(null);
  mockEmFoco = true;
  jest.useFakeTimers({ now: new Date(2026, 10, 19, 14, 30), advanceTimers: true });
  tudoConcedido(true);
  mock(nativo.estadoVigia).mockReturnValue({ vigiaLigado: false, ativo: false });
  mock(nativo.estadoBloqueio).mockReturnValue({ bloqueado: false, motivo: null, frase: null });
  reiniciarRestaurado();
  mock(lerModo).mockResolvedValue('idoso');
  mock(lerPareado).mockResolvedValue(true);
  mock(lerConfigLocal).mockResolvedValue(null);
  mock(assinarConfig).mockReturnValue(jest.fn());
});
afterEach(() => jest.useRealTimers());

describe('tela inicial', () => {
  it('mostra relógio, data, faixa do celular, os 6 blocos e Emergência, sem "Isso é golpe?"', async () => {
    await render(<Inicio />);
    expect(await screen.findByText('14:30')).toBeTruthy();
    expect(screen.getByText('Quinta-feira, 19 de novembro')).toBeTruthy();
    expect(screen.getByText('80%')).toBeTruthy();
    expect(screen.getByText('Internet')).toBeTruthy();
    expect(screen.getByText('Lanterna')).toBeTruthy();
    expect(screen.queryByText('Protegida')).toBeNull();
    for (const rotulo of ['Ligar', 'WhatsApp', 'Tirar foto', 'Gravar vídeo', 'Ver fotos', 'Alarmes']) {
      expect(screen.getByText(rotulo)).toBeTruthy();
    }
    expect(screen.queryByText('Isso é golpe?')).toBeNull();
    expect(screen.getByText('Emergência')).toBeTruthy();
  });

  it('"Emergência" abre a tela de emergência', async () => {
    await render(<Inicio />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Emergência' }));
    expect(router.push).toHaveBeenCalledWith('/emergencia');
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

  it('toque longo no relógio pede o código do responsável', async () => {
    await render(<Inicio />);
    await fireEvent(await screen.findByText('14:30'), 'longPress');
    expect(router.push).toHaveBeenCalledWith('/codigo-responsavel');
    expect(router.push).not.toHaveBeenCalledWith('/demo');
  });

  it('toque em Ligar abre os contatos', async () => {
    await render(<Inicio />);
    await fireEvent.press(await screen.findByText('Ligar'));
    expect(router.push).toHaveBeenCalledWith('/contatos');
  });

  it('atalho que não abre mostra aviso', async () => {
    const { startActivityAsync } = jest.requireMock('expo-intent-launcher');
    startActivityAsync.mockRejectedValue(new Error('sem app'));
    await render(<Inicio />);
    await fireEvent.press(await screen.findByText('Ver fotos'));
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith({
        pathname: '/nao-abriu',
        params: { app: 'a galeria' },
      }),
    );
  });

  it('toque duplo no mesmo bloco abre uma vez só', async () => {
    const { startActivityAsync } = jest.requireMock('expo-intent-launcher');
    let liberar: (v: unknown) => void = () => undefined;
    startActivityAsync.mockReturnValue(new Promise((r) => (liberar = r)));
    await render(<Inicio />);
    const bloco = await screen.findByRole('button', { name: 'Ver fotos' });
    const toque = () => bloco.props.onClick({ stopPropagation: () => undefined, nativeEvent: {} });
    // Dois toques seguidos, com o primeiro ainda abrindo (sem esperar a promessa).
    await act(async () => {
      toque();
      toque();
    });
    expect(startActivityAsync).toHaveBeenCalledTimes(1);
    await act(async () => liberar({}));
  });

  it('Ligar que não abre também mostra o aviso', async () => {
    (router.push as jest.Mock).mockImplementationOnce(() => {
      throw new Error('falhou');
    });
    await render(<Inicio />);
    await fireEvent.press(await screen.findByText('Ligar'));
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith({
        pathname: '/nao-abriu',
        params: { app: 'os contatos' },
      }),
    );
  });

  it('bateria com 15% mostra Carregar', async () => {
    mock(useEstadoCelular).mockReturnValue({ bateria: 15, internet: 'wifi', sinal: 3 });
    await render(<Inicio />);
    expect(await screen.findByText('Carregar')).toBeTruthy();
    expect(screen.queryByText('15%')).toBeNull();
  });

  it('carregando com 10% não pede para carregar', async () => {
    mock(useEstadoCelular).mockReturnValue({ bateria: 10, carregando: true, internet: 'wifi', sinal: 3 });
    await render(<Inicio />);
    expect(await screen.findByText('Carregando')).toBeTruthy();
    expect(screen.queryByText('Carregar')).toBeNull();
  });

  it('sem internet mostra Sem internet', async () => {
    mock(useEstadoCelular).mockReturnValue({ bateria: 80, internet: 'nenhuma', sinal: 3 });
    await render(<Inicio />);
    expect(await screen.findByText('Sem internet')).toBeTruthy();
  });

  it('sem internet abre a tela Internet', async () => {
    mock(useEstadoCelular).mockReturnValue({ bateria: 80, carregando: false, internet: 'nenhuma', sinal: 3 });
    await render(<Inicio />);
    await fireEvent.press(await screen.findByText('Sem internet'));
    expect(router.push).toHaveBeenCalledWith('/internet');
  });

  it('com internet abre a tela Internet', async () => {
    await render(<Inicio />);
    await fireEvent.press(await screen.findByText('Internet'));
    expect(router.push).toHaveBeenCalledWith('/internet');
  });

  it('lanterna acende e mostra Acesa', async () => {
    mock(nativo.definirLanterna).mockReturnValue(true);
    await render(<Inicio />);
    await fireEvent.press(await screen.findByText('Lanterna'));
    expect(nativo.definirLanterna).toHaveBeenCalledWith(true);
    expect(await screen.findByText('Acesa')).toBeTruthy();
  });

  it('lanterna que falha não muda o estado', async () => {
    mock(nativo.definirLanterna).mockImplementation(() => {
      throw new Error('falhou');
    });
    await render(<Inicio />);
    await fireEvent.press(await screen.findByText('Lanterna'));
    expect(screen.getByText('Lanterna')).toBeTruthy();
    expect(screen.queryByText('Acesa')).toBeNull();
  });

  it('lanterna escondida sem flash', async () => {
    mock(nativo.lanternaDisponivel).mockReturnValue(false);
    await render(<Inicio />);
    await screen.findByText('14:30');
    expect(screen.queryByText('Lanterna')).toBeNull();
  });

  it('lanternaDisponivel que lança esconde a lanterna', async () => {
    mock(nativo.lanternaDisponivel).mockImplementation(() => {
      throw new Error('falhou');
    });
    await render(<Inicio />);
    await screen.findByText('14:30');
    expect(screen.queryByText('Lanterna')).toBeNull();
  });

  it('bateria só mostra, não abre nada', async () => {
    await render(<Inicio />);
    await fireEvent.press(await screen.findByText('80%'));
    expect(router.push).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /80%/ })).toBeNull();
  });

  it('fica clara no modo escuro', async () => {
    mock(useColorScheme).mockReturnValue('dark');
    await render(<Inicio />);
    const tela = await screen.findByTestId('tela-inicio');
    expect(StyleSheet.flatten(tela.props.style).backgroundColor).toBe('#F7F4EE');
  });

  it('com permissão pendente, redireciona só na primeira visita da execução', async () => {
    tudoConcedido(false);
    const primeira = await render(<Inicio />);
    await waitFor(() => expect(mockRedirect).toHaveBeenCalledWith('/primeira-execucao'));
    expect(screen.queryByText('Alarmes')).toBeNull();

    mockRedirect.mockClear();
    await primeira.unmount();
    await render(<Inicio />);
    expect(await screen.findByText('Alarmes')).toBeTruthy();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it('proteção pendente mostra Ativar a proteção no mesmo lugar e abre /primeira-execucao', async () => {
    tudoConcedido(true);
    const primeira = await render(<Inicio />);
    await screen.findByText('Alarmes');
    expect(screen.queryByText('Ativar a proteção')).toBeNull();
    await primeira.unmount();

    tudoConcedido(false);
    await render(<Inicio />);
    const aviso = await screen.findByRole('button', { name: 'Ativar a proteção' });
    expect(StyleSheet.flatten(aviso.props.style).minHeight).toBeGreaterThanOrEqual(72);
    expect(screen.queryByText('Protegida')).toBeNull();
    await fireEvent.press(aviso);
    expect(router.push).toHaveBeenCalledWith('/primeira-execucao');
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it('relê as permissões ao voltar ao app e mostra o aviso, sem redirecionar', async () => {
    // Várias partes da tela ouvem o AppState (permissões, bloqueio, perdidas): chama todas.
    const ouvintes: ((estado: string) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, f) => {
      ouvintes.push(f as (estado: string) => void);
      return { remove: jest.fn() };
    });
    const aoMudar = (estado: string) => ouvintes.forEach((f) => f(estado));
    await render(<Inicio />);
    await screen.findByText('Alarmes');
    tudoConcedido(false);
    await act(async () => aoMudar('active'));
    expect(await screen.findByText('Ativar a proteção')).toBeTruthy();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it('bloqueio ativo não leva às configurações', async () => {
    tudoConcedido(false);
    mock(nativo.ehTelaInicialPadrao).mockReturnValue(true);
    mock(nativo.estadoVigia).mockReturnValue({ vigiaLigado: true, ativo: true });
    await render(<Inicio />);
    const faixa = await screen.findByText('Peça para a família terminar a proteção');
    expect(mockRedirect).not.toHaveBeenCalledWith('/primeira-execucao');
    expect(screen.queryByText('Ativar a proteção')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Peça para a família terminar a proteção' })).toBeNull();
    expect(faixa).toBeTruthy();
  });

  it('volta depois de restaurar mostra liberado', async () => {
    marcarRestaurado();
    await render(<Inicio />);
    await waitFor(() => expect(mockRedirect).toHaveBeenCalledWith('/celular-liberado'));
  });
});

describe('idoso sem parear', () => {
  it('vai para o parear da primeira vez (com o Voltar)', async () => {
    mock(lerPareado).mockResolvedValue(false);
    await render(<Inicio />);
    await waitFor(() => expect(mockRedirect).toHaveBeenCalledWith('/parear?primeira=1'));
  });

  it('pareado, fica no início', async () => {
    await render(<Inicio />);
    await screen.findByText('Alarmes');
    await act(async () => undefined);
    expect(mockRedirect).not.toHaveBeenCalledWith('/parear?primeira=1');
  });

  it('no modo responsável não manda parear', async () => {
    mock(lerModo).mockResolvedValue('responsavel');
    mock(lerPareado).mockResolvedValue(false);
    await render(<Inicio />);
    await screen.findByText('Alarmes');
    await act(async () => undefined);
    expect(mockRedirect).not.toHaveBeenCalledWith('/parear?primeira=1');
  });
});

describe('faixa de ligação perdida', () => {
  const ana = { nome: 'Ana', numero: '+5511987654321', quantidade: 1 };

  it('sem perdida e sem pendência não há faixa', async () => {
    await render(<Inicio />);
    await screen.findByText('Alarmes');
    expect(screen.queryByText('Protegida')).toBeNull();
    expect(screen.queryByText('Ativar a proteção')).toBeNull();
    expect(screen.queryByText('Ligar de volta')).toBeNull();
  });

  it('com perdida mostra o contato e Ligar de volta abre a confirmação', async () => {
    mock(nativo.perdidaDeContato).mockReturnValue(ana);
    await render(<Inicio />);
    expect(await screen.findByText('Ana ligou')).toBeTruthy();
    expect(screen.getByText('Você perdeu uma ligação')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Ligar de volta para Ana' }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/ligar',
      params: { numero: '+5511987654321' },
    });
  });

  it('com várias diz quantas', async () => {
    mock(nativo.perdidaDeContato).mockReturnValue({ ...ana, quantidade: 3 });
    await render(<Inicio />);
    expect(await screen.findByText('Você perdeu 3 ligações')).toBeTruthy();
  });

  it('pendência tem prioridade sobre a perdida', async () => {
    consumirPrimeiraVisita(); // sem redirecionar para a configuração
    tudoConcedido(false);
    mock(nativo.perdidaDeContato).mockReturnValue(ana);
    await render(<Inicio />);
    expect(await screen.findByText('Ativar a proteção')).toBeTruthy();
    expect(screen.queryByText('Ana ligou')).toBeNull();
  });

  it('se o nativo lança, não há faixa', async () => {
    mock(nativo.perdidaDeContato).mockImplementation(() => {
      throw new Error('sem módulo');
    });
    await render(<Inicio />);
    await screen.findByText('Alarmes');
    expect(screen.queryByText('Ligar de volta')).toBeNull();
  });

  it('relê ao voltar ao primeiro plano', async () => {
    const ouvintes: ((estado: string) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, f) => {
      ouvintes.push(f as (estado: string) => void);
      return { remove: jest.fn() };
    });
    const aoMudar = (estado: string) => ouvintes.forEach((f) => f(estado));
    await render(<Inicio />);
    await screen.findByText('Alarmes');
    expect(screen.queryByText('Ana ligou')).toBeNull();
    mock(nativo.perdidaDeContato).mockReturnValue(ana);
    await act(async () => aoMudar('active'));
    expect(await screen.findByText('Ana ligou')).toBeTruthy();
  });
});

describe('bloqueio de mensagens', () => {
  it('bloqueado: o quadro aparece na tela inicial, sem o WhatsApp e com os outros atalhos', async () => {
    mock(nativo.estadoBloqueio).mockReturnValue({ bloqueado: true, motivo: 'Número novo pedindo dinheiro', frase: 'Não faça o Pix.' });
    await render(<Inicio />);
    expect(await screen.findByText('WhatsApp, Facebook e SMS estão pausados.')).toBeTruthy();
    expect(screen.getByText('Número novo pedindo dinheiro')).toBeTruthy();
    expect(screen.queryByText('WhatsApp')).toBeNull();
    for (const atalho of ['Ligar', 'Tirar foto', 'Gravar vídeo', 'Ver fotos', 'Alarmes']) expect(screen.getByText(atalho)).toBeTruthy();
    // A emergência continua à mão durante o bloqueio de mensagens.
    expect(screen.getByText('Emergência')).toBeTruthy();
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
    const rolagem = screen.getByTestId('tela-inicio');
    const conteudo = StyleSheet.flatten(rolagem.props.contentContainerStyle);
    expect(conteudo.flex).toBeUndefined();
    expect(conteudo.flexGrow).toBe(1);
  });
});

// "Funções da tela inicial": o responsável escolhe quais botões aparecem (Alarmes fica sempre).
describe('funções escolhidas pelo responsável', () => {
  const config = (funcoes: string[]) => ({
    versao: 2,
    regraLigacoes: 'avisar',
    numerosExtras: [],
    funcoes,
    contatos: [],
  });

  it('mostra só as funções ligadas, mais Alarmes', async () => {
    mock(lerConfigLocal).mockResolvedValue(config(['ligar', 'camera']));
    await render(<Inicio />);
    expect(await screen.findByText('Tirar foto')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('WhatsApp')).toBeNull());
    expect(screen.getByText('Ligar')).toBeTruthy();
    expect(screen.getByText('Alarmes')).toBeTruthy();
    expect(screen.queryByText('Gravar vídeo')).toBeNull();
    expect(screen.queryByText('Ver fotos')).toBeNull();
  });

  it('configuração nova da família muda os botões na hora, sem reabrir a tela', async () => {
    let aoMudar: (c: unknown) => void = () => undefined;
    mock(assinarConfig).mockImplementation((f) => {
      aoMudar = f;
      return jest.fn();
    });
    await render(<Inicio />);
    expect(await screen.findByText('WhatsApp')).toBeTruthy();
    await act(async () => aoMudar(config(['mensagens'])));
    expect(screen.getByText('WhatsApp')).toBeTruthy();
    expect(screen.queryByText('Tirar foto')).toBeNull();
    expect(screen.getByText('Alarmes')).toBeTruthy();
  });
});
