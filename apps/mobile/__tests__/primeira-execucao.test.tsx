import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as IntentLauncher from 'expo-intent-launcher';
import { AppState, Linking, PermissionsAndroid, Platform } from 'react-native';

import PrimeiraExecucao from '../app/primeira-execucao';
import * as nativo from '../modules/protecao-android';
import { configurarAssistente } from '../src/configurarAssistente';
import { proximaPendente, proximoPasso, reiniciarEstadoDaExecucao } from '../src/estadoPermissoes';

const mockRedirect = jest.fn();
let mockParams: { passo?: string } = {};
jest.mock('expo-router', () => ({
  router: { replace: jest.fn() },
  useLocalSearchParams: () => mockParams,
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
  podeUsarTelaCheia: jest.fn(),
  abrirEscolhaTelaInicial: jest.fn(),
  pedirPapelTriagem: jest.fn(),
  temPapelDiscador: jest.fn(),
  pedirPapelDiscador: jest.fn(),
  numeroDoAparelho: jest.fn(),
}));
jest.mock('../src/configurarAssistente', () => ({ configurarAssistente: jest.fn() }));

const mock = (f: unknown) => f as jest.Mock;
const todos = { telaInicial: true, triagem: true, avisar: true, encerrar: true, assistente: true };

function definir(e: typeof todos) {
  mock(nativo.ehTelaInicialPadrao).mockReturnValue(e.telaInicial);
  mock(nativo.temPapelTriagem).mockReturnValue(e.triagem);
  mock(nativo.podeAvisar).mockReturnValue(e.avisar);
  mock(nativo.temPapelDiscador).mockReturnValue(e.assistente);
  jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(e.encerrar);
}

const abrirIntent = IntentLauncher.startActivityAsync as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  reiniciarEstadoDaExecucao();
  definir(todos);
  mock(nativo.podeUsarTelaCheia).mockReturnValue(true);
  mock(nativo.numeroDoAparelho).mockReturnValue(null);
  mock(nativo.pedirPapelDiscador).mockResolvedValue(true);
  mock(configurarAssistente).mockResolvedValue('ligada');
  abrirIntent.mockReset().mockResolvedValue({ resultCode: 0 });
});

describe('proximaPendente', () => {
  it('a assistente é opcional: fica fora do aviso da tela inicial, mas é o último passo da configuração', () => {
    expect(proximaPendente({ ...todos, assistente: false })).toBeNull();
    expect(proximoPasso({ ...todos, assistente: false })).toBe('assistente');
    expect(proximoPasso({ ...todos, encerrar: false, assistente: false })).toBe('encerrar');
    expect(proximoPasso(todos)).toBeNull();
  });

  it('segue a ordem tela inicial, triagem, avisar, encerrar', () => {
    expect(proximaPendente({ telaInicial: false, triagem: false, avisar: false, encerrar: false, assistente: false })).toBe('telaInicial');
    expect(proximaPendente({ ...todos, triagem: false, avisar: false, encerrar: false })).toBe('triagem');
    expect(proximaPendente({ ...todos, avisar: false, encerrar: false })).toBe('avisar');
    expect(proximaPendente({ ...todos, encerrar: false })).toBe('encerrar');
    expect(proximaPendente(todos)).toBeNull();
  });
});

describe('primeira execução', () => {
  it.each([
    ['telaInicial', 'Usar como tela inicial'],
    ['triagem', 'Ativar aviso de golpe'],
    ['avisar', 'Permitir avisos'],
    ['encerrar', 'Permitir desligar golpista'],
    ['assistente', 'Ligar a assistente'],
  ] as const)('passo %s mostra o botão "%s"', async (passo, botao) => {
    definir({ ...todos, [passo]: false });
    await render(<PrimeiraExecucao />);
    expect(await screen.findByText(botao)).toBeTruthy();
  });

  it('com tudo concedido, vai para /inicio', async () => {
    await render(<PrimeiraExecucao />);
    await waitFor(() => expect(mockRedirect).toHaveBeenCalledWith('/inicio'));
  });

  it('tela inicial: abre a escolha de tela inicial', async () => {
    definir({ ...todos, telaInicial: false });
    await render(<PrimeiraExecucao />);
    await fireEvent.press(await screen.findByText('Usar como tela inicial'));
    expect(nativo.abrirEscolhaTelaInicial).toHaveBeenCalled();
  });

  it('triagem: pede o papel de triagem', async () => {
    definir({ ...todos, triagem: false });
    mock(nativo.pedirPapelTriagem).mockResolvedValue(true);
    await render(<PrimeiraExecucao />);
    await fireEvent.press(await screen.findByText('Ativar aviso de golpe'));
    expect(nativo.pedirPapelTriagem).toHaveBeenCalled();
  });

  it('avisar: pede POST_NOTIFICATIONS no Android 13+ e abre configurações se ainda não pode avisar', async () => {
    jest.spyOn(Platform, 'Version', 'get').mockReturnValue(34);
    definir({ ...todos, avisar: false });
    const pedir = jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue('granted');
    const abrir = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await render(<PrimeiraExecucao />);
    await fireEvent.press(await screen.findByText('Permitir avisos'));
    expect(pedir).toHaveBeenCalledWith('android.permission.POST_NOTIFICATIONS');
    expect(abrir).toHaveBeenCalled();
  });

  it('avisar: não abre configurações quando passou a poder avisar', async () => {
    jest.spyOn(Platform, 'Version', 'get').mockReturnValue(34);
    definir({ ...todos, avisar: false });
    jest.spyOn(PermissionsAndroid, 'request').mockImplementation(async () => {
      mock(nativo.podeAvisar).mockReturnValue(true);
      return 'granted';
    });
    const abrir = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await render(<PrimeiraExecucao />);
    await fireEvent.press(await screen.findByText('Permitir avisos'));
    expect(abrir).not.toHaveBeenCalled();
  });

  it('encerrar: pede ANSWER_PHONE_CALLS', async () => {
    definir({ ...todos, encerrar: false });
    const pedir = jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue('granted');
    await render(<PrimeiraExecucao />);
    await fireEvent.press(await screen.findByText('Permitir desligar golpista'));
    expect(pedir).toHaveBeenCalledWith('android.permission.ANSWER_PHONE_CALLS');
  });

  it('relê as permissões ao voltar ao app e avança o passo', async () => {
    let aoMudar: (estado: string) => void = () => undefined;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, f) => {
      aoMudar = f as typeof aoMudar;
      return { remove: jest.fn() };
    });
    definir({ ...todos, telaInicial: false });
    await render(<PrimeiraExecucao />);
    await screen.findByText('Usar como tela inicial');
    definir({ ...todos, triagem: false });
    await act(async () => aoMudar('active'));
    expect(await screen.findByText('Ativar aviso de golpe')).toBeTruthy();
  });

  it('"Fazer isso depois" vai para /inicio', async () => {
    definir({ ...todos, triagem: false });
    await render(<PrimeiraExecucao />);
    await fireEvent.press(await screen.findByText('Fazer isso depois'));
    expect(router.replace).toHaveBeenCalledWith('/inicio');
  });

  it.each(['denied', 'never_ask_again'] as const)(
    'encerrar: resultado "%s" abre as configurações',
    async (resultado) => {
      definir({ ...todos, encerrar: false });
      jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue(resultado);
      const abrir = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
      await render(<PrimeiraExecucao />);
      await fireEvent.press(await screen.findByText('Permitir desligar golpista'));
      expect(abrir).toHaveBeenCalled();
    },
  );

  it('encerrar: concedido não abre as configurações', async () => {
    definir({ ...todos, encerrar: false });
    jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue('granted');
    const abrir = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await render(<PrimeiraExecucao />);
    await fireEvent.press(await screen.findByText('Permitir desligar golpista'));
    expect(abrir).not.toHaveBeenCalled();
  });

  it('triagem: negado uma vez, o toque seguinte pede de novo', async () => {
    definir({ ...todos, triagem: false });
    mock(nativo.pedirPapelTriagem).mockResolvedValue(false);
    const abrir = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await render(<PrimeiraExecucao />);
    await fireEvent.press(await screen.findByText('Ativar aviso de golpe'));
    expect(nativo.pedirPapelTriagem).toHaveBeenCalledTimes(1);
    expect(abrirIntent).not.toHaveBeenCalled();
    await fireEvent.press(await screen.findByText('Ativar aviso de golpe'));
    expect(nativo.pedirPapelTriagem).toHaveBeenCalledTimes(2);
    expect(abrir).not.toHaveBeenCalled();
  });

  it('triagem: negado duas vezes, abre os apps padrão e não pede mais', async () => {
    definir({ ...todos, triagem: false });
    mock(nativo.pedirPapelTriagem).mockResolvedValue(false);
    await render(<PrimeiraExecucao />);
    await fireEvent.press(await screen.findByText('Ativar aviso de golpe'));
    await fireEvent.press(await screen.findByText('Ativar aviso de golpe'));
    expect(abrirIntent).toHaveBeenCalledWith('android.settings.MANAGE_DEFAULT_APPS_SETTINGS');
    await fireEvent.press(await screen.findByText('Ativar aviso de golpe'));
    expect(nativo.pedirPapelTriagem).toHaveBeenCalledTimes(2);
    expect(abrirIntent).toHaveBeenCalledTimes(2);
  });

  it('triagem: sem a tela de apps padrão, abre as configurações do app', async () => {
    definir({ ...todos, triagem: false });
    mock(nativo.pedirPapelTriagem).mockResolvedValue(false);
    abrirIntent.mockRejectedValue(new Error('sem activity'));
    const abrir = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await render(<PrimeiraExecucao />);
    await fireEvent.press(await screen.findByText('Ativar aviso de golpe'));
    await fireEvent.press(await screen.findByText('Ativar aviso de golpe'));
    expect(abrir).toHaveBeenCalledTimes(1);
  });

  it('avisar: Android 14+ com notificações ligadas e sem tela cheia abre a permissão de tela cheia', async () => {
    jest.spyOn(Platform, 'Version', 'get').mockReturnValue(34);
    definir({ ...todos, avisar: false });
    mock(nativo.podeUsarTelaCheia).mockReturnValue(false);
    jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue('granted');
    const abrir = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await render(<PrimeiraExecucao />);
    await fireEvent.press(await screen.findByText('Permitir avisos'));
    expect(abrirIntent).toHaveBeenCalledWith('android.settings.MANAGE_APP_USE_FULL_SCREEN_INTENT', {
      data: 'package:com.saposidosos.app',
    });
    expect(abrir).not.toHaveBeenCalled();
  });

  it('avisar: notificações negadas abre as configurações do app, não a de tela cheia', async () => {
    jest.spyOn(Platform, 'Version', 'get').mockReturnValue(34);
    definir({ ...todos, avisar: false });
    mock(nativo.podeUsarTelaCheia).mockReturnValue(false);
    jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue('denied');
    const abrir = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await render(<PrimeiraExecucao />);
    await fireEvent.press(await screen.findByText('Permitir avisos'));
    expect(abrirIntent).not.toHaveBeenCalled();
    expect(abrir).toHaveBeenCalled();
  });

  it('se a leitura nativa falhar, mostra o primeiro passo em vez de tela vazia', async () => {
    mock(nativo.temPapelTriagem).mockImplementation(() => {
      throw new Error('módulo indisponível');
    });
    await render(<PrimeiraExecucao />);
    expect(await screen.findByText('Usar como tela inicial')).toBeTruthy();
  });
  describe('passo da assistente', () => {
    const passoAssistente = () => definir({ ...todos, assistente: false });

    it('vem depois dos quatro passos', async () => {
      definir({ ...todos, encerrar: false, assistente: false });
      await render(<PrimeiraExecucao />);
      expect(await screen.findByText('Permitir desligar golpista')).toBeTruthy();
      expect(screen.queryByText('Ligar a assistente')).toBeNull();
    });

    it('mostra o título, o exemplo "dona Maria" e "Fazer isso depois"', async () => {
      passoAssistente();
      await render(<PrimeiraExecucao />);
      expect(await screen.findByText('Deixar a assistente atender desconhecidos')).toBeTruthy();
      expect(screen.getByPlaceholderText('dona Maria')).toBeTruthy();
      expect(screen.getByText('Fazer isso depois')).toBeTruthy();
    });

    it('com o número do aparelho, o campo já vem preenchido', async () => {
      passoAssistente();
      mock(nativo.numeroDoAparelho).mockReturnValue('+5511900000001');
      await render(<PrimeiraExecucao />);
      expect((await screen.findByLabelText('Seu número de celular')).props.value).toBe('+5511900000001');
    });

    it('sem o número do aparelho, o campo começa vazio', async () => {
      passoAssistente();
      await render(<PrimeiraExecucao />);
      expect((await screen.findByLabelText('Seu número de celular')).props.value).toBe('');
    });

    it('pede o papel de discador e liga com o número e o jeito de chamar', async () => {
      passoAssistente();
      mock(nativo.temPapelDiscador).mockReturnValue(false);
      mock(nativo.numeroDoAparelho).mockReturnValue('+5511900000001');
      await render(<PrimeiraExecucao />);
      await fireEvent.changeText(await screen.findByPlaceholderText('dona Maria'), 'dona Maria');
      await fireEvent.press(screen.getByText('Ligar a assistente'));
      await waitFor(() =>
        expect(configurarAssistente).toHaveBeenCalledWith(
          expect.objectContaining({ telefone: '+5511900000001', tratamento: 'dona Maria' }),
        ),
      );
      expect(nativo.pedirPapelDiscador).toHaveBeenCalled();
    });

    it('falhou: mostra a frase de falha e continua na tela', async () => {
      passoAssistente();
      mock(configurarAssistente).mockResolvedValue('falhou');
      mock(nativo.pedirPapelDiscador).mockImplementation(async () => {
        mock(nativo.temPapelDiscador).mockReturnValue(true);
        return true;
      });
      await render(<PrimeiraExecucao />);
      await fireEvent.press(await screen.findByText('Ligar a assistente'));
      expect(
        await screen.findByText('Não deu para ligar a assistente agora. As outras proteções continuam.'),
      ).toBeTruthy();
      expect(mockRedirect).not.toHaveBeenCalled();
    });

    const CHIP = 'Neste chip a assistente não funciona. As outras proteções continuam.';
    const TESTANDO = 'Testando… o celular vai receber duas ligações. Não precisa atender.';

    it('enquanto o teste roda, avisa que vêm duas ligações; ao terminar, o aviso sai', async () => {
      passoAssistente();
      let terminar: (r: string) => void = () => undefined;
      mock(configurarAssistente).mockImplementation(
        (c: { aoTestar?: () => void }) =>
          new Promise((resolver) => {
            c.aoTestar?.();
            terminar = resolver;
          }),
      );
      await render(<PrimeiraExecucao />);
      expect(screen.queryByText(TESTANDO)).toBeNull();
      const botao = await screen.findByText('Ligar a assistente');
      // Sem await: o toque só termina quando o teste termina.
      void fireEvent.press(botao);
      expect(await screen.findByText(TESTANDO)).toBeTruthy();
      await act(async () => terminar('chip_nao_permite'));
      expect(screen.queryByText(TESTANDO)).toBeNull();
    });

    it('chip_nao_permite: mostra a frase do chip e "Continuar" vai para /inicio', async () => {
      passoAssistente();
      mock(configurarAssistente).mockResolvedValue('chip_nao_permite');
      await render(<PrimeiraExecucao />);
      await fireEvent.press(await screen.findByText('Ligar a assistente'));
      expect(await screen.findByText(CHIP)).toBeTruthy();
      expect(screen.queryByText('Não deu para ligar a assistente agora. As outras proteções continuam.')).toBeNull();
      expect(screen.queryByText('Ligar a assistente')).toBeNull();
      expect(router.replace).not.toHaveBeenCalled();
      await fireEvent.press(screen.getByText('Continuar'));
      expect(router.replace).toHaveBeenCalledWith('/inicio');
    });

    it('chip_nao_permite com passo=assistente também fica na tela com a frase do chip', async () => {
      mockParams = { passo: 'assistente' };
      mock(configurarAssistente).mockResolvedValue('chip_nao_permite');
      await render(<PrimeiraExecucao />);
      await fireEvent.press(await screen.findByText('Ligar a assistente'));
      expect(await screen.findByText(CHIP)).toBeTruthy();
      expect(router.replace).not.toHaveBeenCalled();
    });

    it('com passo=assistente mostra o passo mesmo com tudo concedido, inclusive com o papel já em mãos', async () => {
      mockParams = { passo: 'assistente' };
      definir(todos);
      await render(<PrimeiraExecucao />);
      expect(await screen.findByText('Deixar a assistente atender desconhecidos')).toBeTruthy();
      expect(mockRedirect).not.toHaveBeenCalled();
    });

    it('com passo=assistente mostra o passo antes dos outros pendentes e, ao dar certo, vai para /inicio', async () => {
      mockParams = { passo: 'assistente' };
      definir({ ...todos, telaInicial: false });
      await render(<PrimeiraExecucao />);
      await fireEvent.changeText(await screen.findByLabelText('Seu número de celular'), '+5511900000001');
      await fireEvent.press(screen.getByText('Ligar a assistente'));
      await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/inicio'));
      expect(screen.queryByText('Usar como tela inicial')).toBeNull();
    });

    it('"Fazer isso depois" vai para /inicio sem chamar configurarAssistente', async () => {
      passoAssistente();
      await render(<PrimeiraExecucao />);
      await fireEvent.press(await screen.findByText('Fazer isso depois'));
      expect(router.replace).toHaveBeenCalledWith('/inicio');
      expect(configurarAssistente).not.toHaveBeenCalled();
    });
  });
});
