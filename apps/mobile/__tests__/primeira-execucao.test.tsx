import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as IntentLauncher from 'expo-intent-launcher';
import { AppState, Linking, PermissionsAndroid, Platform, StyleSheet, useColorScheme } from 'react-native';

import PrimeiraExecucao, { reiniciarPassoBloqueio } from '../app/primeira-execucao';
import * as nativo from '../modules/protecao-android';
import { estadoPermissoes, proximaPendente, reiniciarEstadoDaExecucao } from '../src/estadoPermissoes';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: jest.fn(() => 'light') }));

const mockRedirect = jest.fn();
jest.mock('expo-router', () => ({
  router: { replace: jest.fn() },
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
  estadoBloqueio: jest.fn(),
  abrirAcessibilidade: jest.fn(),
  abrirInfoDoApp: jest.fn(),
  ehTelefonePadrao: jest.fn(),
  pedirPapelTelefone: jest.fn(),
}));

const mock = (f: unknown) => f as jest.Mock;
const todos = { telaInicial: true, telefone: true, triagem: true, avisar: true, encerrar: true };

function definir(e: typeof todos) {
  mock(nativo.ehTelaInicialPadrao).mockReturnValue(e.telaInicial);
  mock(nativo.ehTelefonePadrao).mockReturnValue(e.telefone);
  mock(nativo.temPapelTriagem).mockReturnValue(e.triagem);
  mock(nativo.podeAvisar).mockReturnValue(e.avisar);
  jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(e.encerrar);
}

const abrirIntent = IntentLauncher.startActivityAsync as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  reiniciarEstadoDaExecucao();
  reiniciarPassoBloqueio();
  definir(todos);
  mock(nativo.podeUsarTelaCheia).mockReturnValue(true);
  abrirIntent.mockReset().mockResolvedValue({ resultCode: 0 });
  mock(nativo.estadoBloqueio).mockReturnValue({ vigiaLigado: true, ativo: true });
});

describe('proximaPendente', () => {
  it('segue a ordem tela inicial, triagem, avisar, encerrar, telefone', () => {
    expect(proximaPendente({ telaInicial: false, telefone: false, triagem: false, avisar: false, encerrar: false })).toBe('telaInicial');
    expect(proximaPendente({ ...todos, triagem: false, avisar: false, encerrar: false, telefone: false })).toBe('triagem');
    expect(proximaPendente({ ...todos, avisar: false, encerrar: false })).toBe('avisar');
    expect(proximaPendente({ ...todos, encerrar: false, telefone: false })).toBe('encerrar');
    expect(proximaPendente({ ...todos, telefone: false })).toBe('telefone');
    expect(proximaPendente(todos)).toBeNull();
  });
});

describe('primeira execução', () => {
  it.each([
    ['telaInicial', 'Passo 1 de 5'],
    ['avisar', 'Passo 3 de 5'],
    ['telefone', 'Passo 5 de 5'],
  ] as const)('passo %s mostra "%s"', async (passo, contador) => {
    definir({ ...todos, [passo]: false });
    await render(<PrimeiraExecucao />);
    expect(await screen.findByText(contador)).toBeTruthy();
    expect(screen.getByText('Vamos proteger seu celular')).toBeTruthy();
  });

  it('fica clara no modo escuro, no visual do launcher', async () => {
    (useColorScheme as jest.Mock).mockReturnValue('dark');
    definir({ ...todos, telaInicial: false });
    await render(<PrimeiraExecucao />);
    const tela = await screen.findByTestId('tela-protecao');
    expect(StyleSheet.flatten(tela.props.style).backgroundColor).toBe('#F7F4EE');
  });

  it.each([
    ['telaInicial', 'Usar como tela inicial'],
    ['triagem', 'Ativar aviso de golpe'],
    ['avisar', 'Permitir avisos'],
    ['encerrar', 'Permitir desligar golpista'],
    ['telefone', 'Ativar'],
  ] as const)('passo %s mostra o botão "%s"', async (passo, botao) => {
    // Com o papel de Telefone a triagem conta como feita, então ela só pende sem o papel.
    definir({ ...todos, [passo]: false, ...(passo === 'triagem' ? { telefone: false } : {}) });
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

  it('telefone: mostra a frase quando é o único pendente', async () => {
    definir({ ...todos, telefone: false });
    await render(<PrimeiraExecucao />);
    expect(await screen.findByText('Usar este app para as ligações')).toBeTruthy();
  });

  it('telefone: "Ativar" pede o papel de Telefone', async () => {
    definir({ ...todos, telefone: false });
    mock(nativo.pedirPapelTelefone).mockResolvedValue(true);
    await render(<PrimeiraExecucao />);
    await fireEvent.press(await screen.findByText('Ativar'));
    expect(nativo.pedirPapelTelefone).toHaveBeenCalled();
  });

  it('telefone: na terceira vez abre os apps padrão e não pede mais', async () => {
    definir({ ...todos, telefone: false });
    mock(nativo.pedirPapelTelefone).mockResolvedValue(false);
    await render(<PrimeiraExecucao />);
    await fireEvent.press(await screen.findByText('Ativar'));
    expect(abrirIntent).not.toHaveBeenCalled();
    await fireEvent.press(await screen.findByText('Ativar'));
    expect(abrirIntent).toHaveBeenCalledWith('android.settings.MANAGE_DEFAULT_APPS_SETTINGS');
    await fireEvent.press(await screen.findByText('Ativar'));
    expect(nativo.pedirPapelTelefone).toHaveBeenCalledTimes(2);
    expect(abrirIntent).toHaveBeenCalledTimes(2);
  });

  it('telefone padrão conta o passo de triagem como feito', async () => {
    definir({ ...todos, triagem: false, telefone: false });
    mock(nativo.ehTelefonePadrao).mockReturnValue(true);
    expect(await estadoPermissoes()).toMatchObject({ telefone: true, triagem: true });
  });

  it('triagem: pede o papel de triagem', async () => {
    definir({ ...todos, triagem: false, telefone: false });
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
    // Várias partes da tela ouvem o AppState (permissões, bloqueio): chama todas.
    const ouvintes: ((estado: string) => void)[] = [];
    const aoMudar = (estado: string) => ouvintes.forEach((f) => f(estado));
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, f) => {
      ouvintes.push(f as (estado: string) => void);
      return { remove: jest.fn() };
    });
    definir({ ...todos, telaInicial: false });
    await render(<PrimeiraExecucao />);
    await screen.findByText('Usar como tela inicial');
    definir({ ...todos, triagem: false, telefone: false });
    await act(async () => aoMudar('active'));
    expect(await screen.findByText('Ativar aviso de golpe')).toBeTruthy();
  });

  it('"Fazer isso depois" vai para /inicio', async () => {
    definir({ ...todos, triagem: false, telefone: false });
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
    definir({ ...todos, triagem: false, telefone: false });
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
    definir({ ...todos, triagem: false, telefone: false });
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
    definir({ ...todos, triagem: false, telefone: false });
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

  describe('prender o celular no app', () => {
    beforeEach(() => mock(nativo.estadoBloqueio).mockReturnValue({ vigiaLigado: false, ativo: false }));

    it('com a proteção completa e o vigia desligado, mostra o passo', async () => {
      await render(<PrimeiraExecucao />);
      expect(await screen.findByText('Prender o celular no app')).toBeTruthy();
      expect(screen.getByText('Último passo')).toBeTruthy();
      expect(
        screen.getByText(
          'Assim o celular fica só nas telas do Sapo e ninguém se perde. Toque no botão. Na tela que abrir, toque em Aplicativos instalados, depois em App família, e ligue.',
        ),
      ).toBeTruthy();
      await fireEvent.press(screen.getByText('Prender o celular'));
      expect(nativo.abrirAcessibilidade).toHaveBeenCalled();
      expect(mockRedirect).not.toHaveBeenCalled();
    });

    it('voltando com o vigia ainda desligado, mostra a ajuda das configurações restritas', async () => {
      const ouvir = jest.spyOn(AppState, 'addEventListener');
      await render(<PrimeiraExecucao />);
      await fireEvent.press(await screen.findByText('Prender o celular'));
      const aoMudar = ouvir.mock.calls.map((c) => c[1] as (s: string) => void);
      await act(async () => aoMudar.forEach((f) => f('active')));
      expect(
        await screen.findByText(
          'O celular não deixou? Toque em Abrir informações, depois nos três pontinhos e em Permitir configurações restritas.',
        ),
      ).toBeTruthy();
      await fireEvent.press(screen.getByText('Abrir informações'));
      expect(nativo.abrirInfoDoApp).toHaveBeenCalled();
    });

    it('"Fazer isso depois" vai para /inicio', async () => {
      await render(<PrimeiraExecucao />);
      await fireEvent.press(await screen.findByText('Fazer isso depois'));
      expect(router.replace).toHaveBeenCalledWith('/inicio');
    });

    it('com o vigia ligado vai para /inicio', async () => {
      mock(nativo.estadoBloqueio).mockReturnValue({ vigiaLigado: true, ativo: true });
      await render(<PrimeiraExecucao />);
      await waitFor(() => expect(mockRedirect).toHaveBeenCalledWith('/inicio'));
    });
  });
});
