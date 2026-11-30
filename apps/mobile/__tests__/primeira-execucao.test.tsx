import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as IntentLauncher from 'expo-intent-launcher';
import { AppState, Linking, PermissionsAndroid, Platform, StyleSheet, useColorScheme } from 'react-native';

import PrimeiraExecucao, { reiniciarPassoBloqueio } from '../app/primeira-execucao';
import * as nativo from '../modules/protecao-android';
import { configurarAssistente } from '../src/configurarAssistente';
import { estadoPermissoes, proximaPendente, proximoPasso, reiniciarEstadoDaExecucao } from '../src/estadoPermissoes';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: jest.fn(() => 'light') }));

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
  estadoVigia: jest.fn(),
  abrirAcessibilidade: jest.fn(),
  abrirInfoDoApp: jest.fn(),
  ehTelefonePadrao: jest.fn(),
  pedirPapelTelefone: jest.fn(),
  leitorAtivo: jest.fn(),
  abrirConfiguracaoAcessibilidade: jest.fn(),
  temTotp: jest.fn(),
  gerarSegredoTotp: jest.fn(),
  confirmarTotp: jest.fn(),
  temPapelDiscador: jest.fn(),
  assistenteLigada: jest.fn(),
  pedirPapelDiscador: jest.fn(),
  numeroDoAparelho: jest.fn(),
  estadoTrava: jest.fn(),
  abrirTravaDoAndroid: jest.fn(),
  acessoNotificacoesLigado: jest.fn(),
  abrirAcessoNotificacoes: jest.fn(),
}));
jest.mock('../src/configurarAssistente', () => ({ configurarAssistente: jest.fn() }));

const mock = (f: unknown) => f as jest.Mock;
const todos = {
  telaInicial: true,
  telefone: true,
  triagem: true,
  avisar: true,
  leitorWhatsapp: true,
  responsavel: true,
  encerrar: true,
  assistente: true,
};

function definir(e: typeof todos) {
  mock(nativo.ehTelaInicialPadrao).mockReturnValue(e.telaInicial);
  mock(nativo.ehTelefonePadrao).mockReturnValue(e.telefone);
  mock(nativo.temPapelTriagem).mockReturnValue(e.triagem);
  mock(nativo.podeAvisar).mockReturnValue(e.avisar);
  mock(nativo.leitorAtivo).mockReturnValue(e.leitorWhatsapp);
  mock(nativo.temTotp).mockReturnValue(e.responsavel);
  // O papel de discador é o passo `telefone`; o passo `assistente` é a assistente configurada.
  mock(nativo.temPapelDiscador).mockReturnValue(e.telefone);
  mock(nativo.assistenteLigada).mockReturnValue(e.assistente);
  jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(e.encerrar);
}

const abrirIntent = IntentLauncher.startActivityAsync as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  reiniciarEstadoDaExecucao();
  reiniciarPassoBloqueio();
  definir(todos);
  mock(nativo.podeUsarTelaCheia).mockReturnValue(true);
  mock(nativo.numeroDoAparelho).mockReturnValue(null);
  mock(nativo.pedirPapelDiscador).mockResolvedValue(true);
  mock(configurarAssistente).mockResolvedValue('ligada');
  abrirIntent.mockReset().mockResolvedValue({ resultCode: 0 });
  mock(nativo.estadoVigia).mockReturnValue({ vigiaLigado: true, ativo: true });
  mock(nativo.estadoTrava).mockReturnValue({ comSenha: false, viuTrava: false });
  mock(nativo.acessoNotificacoesLigado).mockReturnValue(true);
});

describe('proximaPendente', () => {
  it('a assistente é opcional: fica fora do aviso da tela inicial, mas é o último passo da configuração', () => {
    expect(proximaPendente({ ...todos, assistente: false })).toBeNull();
    expect(proximoPasso({ ...todos, assistente: false })).toBe('assistente');
    expect(proximoPasso({ ...todos, encerrar: false, assistente: false })).toBe('encerrar');
    expect(proximoPasso(todos)).toBeNull();
  });

  it('segue a ordem tela inicial, triagem, avisar, leitura do WhatsApp, responsável, encerrar, telefone', () => {
    const nada = Object.fromEntries(Object.keys(todos).map((k) => [k, false])) as typeof todos;
    expect(proximaPendente(nada)).toBe('telaInicial');
    expect(proximaPendente({ ...nada, telaInicial: true })).toBe('triagem');
    expect(proximaPendente({ ...nada, telaInicial: true, triagem: true })).toBe('avisar');
    expect(proximaPendente({ ...todos, leitorWhatsapp: false, responsavel: false, encerrar: false })).toBe('leitorWhatsapp');
    expect(proximaPendente({ ...todos, responsavel: false, encerrar: false })).toBe('responsavel');
    expect(proximaPendente({ ...todos, encerrar: false, telefone: false })).toBe('encerrar');
    expect(proximaPendente({ ...todos, telefone: false })).toBe('telefone');
    expect(proximaPendente(todos)).toBeNull();
  });
});

describe('primeira execução', () => {
  it.each([
    ['telaInicial', 'Passo 1 de 7'],
    ['avisar', 'Passo 3 de 7'],
    ['telefone', 'Passo 7 de 7'],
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
    ['leitorWhatsapp', 'Ativar proteção do WhatsApp'],
    ['encerrar', 'Permitir desligar golpista'],
    ['telefone', 'Ativar'],
    ['assistente', 'Ligar a assistente'],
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

  it('acessibilidade desligada: mostra a frase e o botão que abre a configuração', async () => {
    definir({ ...todos, leitorWhatsapp: false });
    await render(<PrimeiraExecucao />);
    expect(
      await screen.findByText(
        'Para avisar quando uma mensagem do WhatsApp for golpe, o app precisa ver a tela do WhatsApp. Ele só olha o WhatsApp. As mensagens não saem do celular, a não ser as suspeitas, e mesmo essas vão sem CPF, telefone, cartão ou e-mail. Se aparecer um golpe, o app pausa o WhatsApp, o Facebook e o SMS até o responsável liberar.',
      ),
    ).toBeTruthy();
    await fireEvent.press(screen.getByText('Ativar proteção do WhatsApp'));
    expect(nativo.abrirConfiguracaoAcessibilidade).toHaveBeenCalled();
  });

  describe('responsável', () => {
    const CHAVE = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    beforeEach(() => {
      definir({ ...todos, responsavel: false });
      mock(nativo.gerarSegredoTotp).mockReturnValue(CHAVE);
    });

    it('avisa antes de tudo que o responsável precisa do Google Authenticator instalado', async () => {
      await render(<PrimeiraExecucao />);
      expect(
        await screen.findByText(
          'O responsável precisa ter o Google Authenticator instalado no celular dele. É com esse app que ele libera o WhatsApp, o Facebook e o SMS se aparecer um golpe. Ele é grátis, na Play Store e na App Store.',
        ),
      ).toBeTruthy();
      expect(
        screen.getByText(
          '1. No celular do responsável, abra o Google Authenticator, toque em + e depois em Inserir chave de configuração.',
        ),
      ).toBeTruthy();
      expect(screen.getByText('2. Digite a chave abaixo.')).toBeTruthy();
      expect(screen.getByText('3. Digite aqui o código de 6 números que aparecer.')).toBeTruthy();
    });

    it('mostra o contador no visual do launcher', async () => {
      await render(<PrimeiraExecucao />);
      expect(await screen.findByText('Passo 5 de 7')).toBeTruthy();
      expect(screen.getByText('Quem pode liberar o WhatsApp')).toBeTruthy();
    });

    it('mostra a chave em grupos de 4, a conta e o tipo', async () => {
      await render(<PrimeiraExecucao />);
      expect(await screen.findByText('GEZD GNBV GY3T QOJQ GEZD GNBV GY3T QOJQ')).toBeTruthy();
      expect(screen.getByText('Conta: App família')).toBeTruthy();
      expect(screen.getByText('Tipo: baseada em tempo')).toBeTruthy();
      expect(nativo.gerarSegredoTotp).toHaveBeenCalledTimes(1);
    });

    it('primeiro código certo conclui o passo', async () => {
      mock(nativo.confirmarTotp).mockImplementation(() => {
        mock(nativo.temTotp).mockReturnValue(true);
        return true;
      });
      await render(<PrimeiraExecucao />);
      await fireEvent.changeText(await screen.findByLabelText('Primeiro código de 6 números'), '287082');
      await fireEvent.press(screen.getByRole('button', { name: 'Confirmar' }));
      expect(nativo.confirmarTotp).toHaveBeenCalledWith('287082');
      await waitFor(() => expect(mockRedirect).toHaveBeenCalledWith('/inicio'));
    });

    it('código errado avisa e mantém a chave na tela', async () => {
      mock(nativo.confirmarTotp).mockReturnValue(false);
      await render(<PrimeiraExecucao />);
      await fireEvent.changeText(await screen.findByLabelText('Primeiro código de 6 números'), '000000');
      await fireEvent.press(screen.getByRole('button', { name: 'Confirmar' }));
      expect(screen.getByText('Esse código não bateu. Confira a chave e digite o código que aparece agora.')).toBeTruthy();
      expect(screen.getByText('GEZD GNBV GY3T QOJQ GEZD GNBV GY3T QOJQ')).toBeTruthy();
    });

    it('"Fazer isso depois" continua indo para /inicio', async () => {
      await render(<PrimeiraExecucao />);
      await fireEvent.press(await screen.findByText('Fazer isso depois'));
      expect(router.replace).toHaveBeenCalledWith('/inicio');
    });
  });

  describe('tela de bloqueio: senha e aviso das mensagens', () => {
    beforeEach(() => mock(nativo.estadoVigia).mockReturnValue({ vigiaLigado: false, ativo: false }));

    it('pede para tirar a senha antes de prender', async () => {
      mock(nativo.estadoTrava).mockReturnValue({ comSenha: true, viuTrava: false });
      await render(<PrimeiraExecucao />);
      expect(await screen.findByText('Tirar a senha da tela')).toBeTruthy();
      expect(screen.getByText('Assim o celular abre com um toque. Na próxima tela, escolha Nenhum.')).toBeTruthy();
      await fireEvent.press(screen.getByText('Abrir a tela de bloqueio'));
      expect(nativo.abrirTravaDoAndroid).toHaveBeenCalled();
    });

    it('senha não tem Fazer isso depois', async () => {
      mock(nativo.estadoTrava).mockReturnValue({ comSenha: true, viuTrava: false });
      await render(<PrimeiraExecucao />);
      await screen.findByText('Tirar a senha da tela');
      expect(screen.queryByText('Fazer isso depois')).toBeNull();
    });

    it('viu a trava conta como pendente', async () => {
      mock(nativo.estadoTrava).mockReturnValue({ comSenha: false, viuTrava: true });
      await render(<PrimeiraExecucao />);
      expect(await screen.findByText('Tirar a senha da tela')).toBeTruthy();
    });

    it('pede o aviso das mensagens depois da senha', async () => {
      mock(nativo.acessoNotificacoesLigado).mockReturnValue(false);
      await render(<PrimeiraExecucao />);
      expect(await screen.findByText('Avisar das mensagens')).toBeTruthy();
      expect(
        screen.getByText(
          'Para a tela de bloqueio dizer quando chegar mensagem no WhatsApp. Ligue o App família na próxima tela.',
        ),
      ).toBeTruthy();
      await fireEvent.press(screen.getByText('Ligar o aviso'));
      expect(nativo.abrirAcessoNotificacoes).toHaveBeenCalled();
    });

    it('pular mensagens leva a Prender o celular', async () => {
      mock(nativo.acessoNotificacoesLigado).mockReturnValue(false);
      await render(<PrimeiraExecucao />);
      await fireEvent.press(await screen.findByText('Fazer isso depois'));
      expect(await screen.findByText('Prender o celular no app')).toBeTruthy();
    });

    it('com o celular preso não mostra os passos novos', async () => {
      mock(nativo.estadoVigia).mockReturnValue({ vigiaLigado: true, ativo: true });
      mock(nativo.estadoTrava).mockReturnValue({ comSenha: true, viuTrava: false });
      mock(nativo.acessoNotificacoesLigado).mockReturnValue(false);
      await render(<PrimeiraExecucao />);
      await waitFor(() => expect(mockRedirect).toHaveBeenCalledWith('/inicio'));
      expect(screen.queryByText('Tirar a senha da tela')).toBeNull();
    });
  });

  describe('prender o celular no app', () => {
    beforeEach(() => mock(nativo.estadoVigia).mockReturnValue({ vigiaLigado: false, ativo: false }));

    it('com a proteção completa e o vigia desligado, mostra o passo', async () => {
      await render(<PrimeiraExecucao />);
      expect(await screen.findByText('Prender o celular no app')).toBeTruthy();
      expect(screen.getByText('Último passo')).toBeTruthy();
      expect(
        screen.getByText(
          'Assim o celular fica só nas telas do Sapo e ninguém se perde. Toque no botão. Na tela que abrir, toque em Aplicativos instalados, depois em App família: prender o celular, e ligue.',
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
      mock(nativo.estadoVigia).mockReturnValue({ vigiaLigado: true, ativo: true });
      await render(<PrimeiraExecucao />);
      await waitFor(() => expect(mockRedirect).toHaveBeenCalledWith('/inicio'));
    });
  });

  describe('passo da assistente', () => {
    it('pulando a assistente com o vigia desligado, vem o passo de prender o celular', async () => {
      definir({ ...todos, assistente: false });
      mock(nativo.estadoVigia).mockReturnValue({ vigiaLigado: false, ativo: false });
      await render(<PrimeiraExecucao />);
      expect(await screen.findByText('Passo extra')).toBeTruthy();
      await fireEvent.press(screen.getByText('Fazer isso depois'));
      expect(await screen.findByText('Prender o celular no app')).toBeTruthy();
    });

    const passoAssistente = () => definir({ ...todos, assistente: false });

    it('vem depois dos passos de proteção', async () => {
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
      expect(mockRedirect).not.toHaveBeenCalled();
      // Segue a configuração: com o vigia já ligado, não falta nada e vai para /inicio.
      await fireEvent.press(screen.getByText('Continuar'));
      await waitFor(() => expect(mockRedirect).toHaveBeenCalledWith('/inicio'));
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

    it('"Fazer isso depois" segue a configuração (vigia ligado: /inicio) sem chamar configurarAssistente', async () => {
      passoAssistente();
      await render(<PrimeiraExecucao />);
      await fireEvent.press(await screen.findByText('Fazer isso depois'));
      await waitFor(() => expect(mockRedirect).toHaveBeenCalledWith('/inicio'));
      expect(configurarAssistente).not.toHaveBeenCalled();
    });
  });
});
