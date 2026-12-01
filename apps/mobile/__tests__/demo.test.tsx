import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { PermissionsAndroid, StyleSheet } from 'react-native';

import Demo from '../app/demo';
import * as nativo from '../modules/protecao-android';
import { CONTATOS_DEMO } from '../src/contatos';
import { analisarMensagens } from '../src/analisarMensagens';

import { escolherModo, lerPareado } from '../src/modo';

const mockRecomecar = jest.fn();
jest.mock('../src/recomecar', () => ({ useRecomecar: () => mockRecomecar }));
jest.mock('expo-router', () => ({ router: { replace: jest.fn(), push: jest.fn() } }));
jest.mock('../src/analisarMensagens', () => ({ analisarMensagens: jest.fn(async () => undefined) }));
jest.mock('../src/modo', () => ({ lerPareado: jest.fn(), escolherModo: jest.fn(async () => undefined) }));
jest.mock('../modules/protecao-android', () => ({
  bloquear: jest.fn(() => true),
  enfileirarEvento: jest.fn(),
  ehTelaInicialPadrao: jest.fn(() => true),
  ehTelefonePadrao: jest.fn(() => false),
  temPapelTriagem: jest.fn(() => false),
  podeAvisar: jest.fn(() => true),
  leitorAtivo: jest.fn(() => true),
  versaoBase: jest.fn(() => 7),
  totalNumeros: jest.fn(),
  regra: jest.fn(() => 'avisar'),
  definirRegra: jest.fn(),
  adicionarNumeroTeste: jest.fn(),
  gravarContatos: jest.fn(() => true),
  estadoVigia: jest.fn(() => ({ vigiaLigado: true, ativo: true })),
  restaurarCelular: jest.fn(),
  temPapelDiscador: jest.fn(() => true),
  assistenteLigada: jest.fn(() => false),
  definirAssistente: jest.fn(),
  devolverPapelDiscador: jest.fn(),
}));

const mock = (f: unknown) => f as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mock(nativo.totalNumeros).mockReturnValue(3);
  mock(nativo.regra).mockReturnValue('avisar');
  mock(lerPareado).mockResolvedValue(false);
  mock(nativo.temPapelDiscador).mockReturnValue(true);
  mock(nativo.assistenteLigada).mockReturnValue(false);
  jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(false);
});

describe('painel de demo', () => {
  it('mostra versão da base, total de números e as 6 permissões', async () => {
    await render(<Demo />);
    expect(await screen.findByText('Versão da base: 7')).toBeTruthy();
    expect(screen.getByText('Números na base: 3')).toBeTruthy();
    expect(screen.getByText('Tela inicial: sim')).toBeTruthy();
    expect(screen.getByText('Triagem de chamadas: não')).toBeTruthy();
    expect(screen.getByText('Avisos: sim')).toBeTruthy();
    expect(screen.getByText('Leitura do WhatsApp: sim')).toBeTruthy();
    expect(screen.queryByText(/Responsável cadastrado/)).toBeNull();
    expect(screen.getByText('Desligar chamada: não')).toBeTruthy();
  });

  it('mostra a regra atual e trocar chama definirRegra("bloquear")', async () => {
    await render(<Demo />);
    await screen.findByText('Versão da base: 7');
    expect(screen.getByText('Regra: avisar')).toBeTruthy();
    await fireEvent.press(screen.getByText('Trocar para bloquear'));
    expect(nativo.definirRegra).toHaveBeenCalledWith('bloquear');
    expect(screen.getByText('Regra: bloquear')).toBeTruthy();
  });

  it('adiciona o número digitado como falso_banco e atualiza o total', async () => {
    await render(<Demo />);
    await screen.findByText('Versão da base: 7');
    mock(nativo.totalNumeros).mockReturnValue(4);
    await fireEvent.changeText(screen.getByPlaceholderText('Número de teste'), '+5511900000009');
    await fireEvent.press(screen.getByText('Adicionar'));
    expect(nativo.adicionarNumeroTeste).toHaveBeenCalledWith('+5511900000009', 'falso_banco');
    expect(screen.getByText('Números na base: 4')).toBeTruthy();
  });

  it('avisa quando o número não entrou na base', async () => {
    await render(<Demo />);
    await screen.findByText('Versão da base: 7');
    await fireEvent.changeText(screen.getByPlaceholderText('Número de teste'), '123');
    await fireEvent.press(screen.getByText('Adicionar'));
    const aviso = screen.getByText('Número inválido. Use DDD + número.');
    expect(StyleSheet.flatten(aviso.props.style).fontSize).toBeGreaterThanOrEqual(17);
    expect(screen.getByText('Números na base: 3')).toBeTruthy();
  });

  it('não mostra o aviso quando o número entrou', async () => {
    await render(<Demo />);
    await screen.findByText('Versão da base: 7');
    mock(nativo.totalNumeros).mockReturnValue(4);
    await fireEvent.changeText(screen.getByPlaceholderText('Número de teste'), '11900000009');
    await fireEvent.press(screen.getByText('Adicionar'));
    expect(screen.queryByText('Número inválido. Use DDD + número.')).toBeNull();
  });

  it('"Voltar ao início" volta para /inicio', async () => {
    await render(<Demo />);
    await fireEvent.press(await screen.findByText('Voltar ao início'));
    expect(router.replace).toHaveBeenCalledWith('/inicio');
  });

  it('Colocar contatos de exemplo grava os 5 contatos e mostra o total', async () => {
    await render(<Demo />);
    await screen.findByText('Versão da base: 7');
    await fireEvent.press(screen.getByText('Colocar contatos de exemplo'));
    expect(nativo.gravarContatos).toHaveBeenCalledWith(CONTATOS_DEMO);
    expect(screen.getByText('Contatos: 5')).toBeTruthy();
  });

  it('Tirar os contatos grava lista vazia', async () => {
    await render(<Demo />);
    await screen.findByText('Versão da base: 7');
    await fireEvent.press(screen.getByText('Tirar os contatos'));
    expect(nativo.gravarContatos).toHaveBeenCalledWith([]);
    expect(screen.getByText('Contatos: 0')).toBeTruthy();
  });

  it('mostra se o bloqueio está ligado', async () => {
    await render(<Demo />);
    expect(await screen.findByText('Bloqueio: sim')).toBeTruthy();
  });

  it('não tem mais os botões que pulavam o código do responsável', async () => {
    await render(<Demo />);
    await screen.findByText('Versão da base: 7');
    expect(screen.queryByText('Voltar ao celular normal')).toBeNull();
    expect(screen.queryByText('Digitar o código do responsável')).toBeNull();
  });

  it('depois de pareado, a regra não se troca aqui', async () => {
    mock(lerPareado).mockResolvedValue(true);
    await render(<Demo />);
    expect(await screen.findByText('Quem muda é a família')).toBeTruthy();
    expect(screen.queryByText('Trocar para bloquear')).toBeNull();
  });

  it('"Mostrar código para a família" abre o pareamento', async () => {
    await render(<Demo />);
    await fireEvent.press(await screen.findByText('Mostrar código para a família'));
    expect(router.push).toHaveBeenCalledWith('/parear');
  });

  it('"Usar como celular da família" pede confirmação antes de trocar o modo', async () => {
    await render(<Demo />);
    await fireEvent.press(await screen.findByText('Usar como celular da família'));
    expect(escolherModo).not.toHaveBeenCalled();
    expect(screen.getByText(/a família para de acompanhar/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Cancelar'));
    expect(screen.queryByText(/a família para de acompanhar/)).toBeNull();
    await fireEvent.press(screen.getByText('Usar como celular da família'));
    await fireEvent.press(screen.getByText('Trocar'));
    expect(escolherModo).toHaveBeenCalledWith('responsavel');
    expect(mockRecomecar).toHaveBeenCalledWith('familia');
  });

  it('mostra o interruptor da assistente e ligar chama definirAssistente', async () => {
    await render(<Demo />);
    const chave = await screen.findByRole('switch', { name: 'Assistente atende desconhecidos' });
    await fireEvent(chave, 'valueChange', true);
    expect(nativo.definirAssistente).toHaveBeenCalledWith(expect.objectContaining({ ligada: true }));
  });

  it('sem papel de discador: interruptor desativado e explica', async () => {
    mock(nativo.temPapelDiscador).mockReturnValue(false);
    await render(<Demo />);
    const chave = await screen.findByRole('switch', { name: 'Assistente atende desconhecidos' });
    expect(chave.props.disabled || chave.props.accessibilityState?.disabled).toBeTruthy();
    expect(screen.getByText('Falta virar o telefone padrão')).toBeTruthy();
  });

  it('"Ligações atendidas" navega', async () => {
    await render(<Demo />);
    await fireEvent.press(await screen.findByText('Ligações atendidas'));
    expect(router.push).toHaveBeenCalledWith('/ligacoes-atendidas');
  });

  it('"Configurar a assistente" abre o passo da assistente', async () => {
    await render(<Demo />);
    await fireEvent.press(await screen.findByText('Configurar a assistente'));
    expect(router.push).toHaveBeenCalledWith('/primeira-execucao?passo=assistente');
  });

  it('"Devolver o telefone ao aparelho" chama devolverPapelDiscador', async () => {
    await render(<Demo />);
    await fireEvent.press(await screen.findByText('Devolver o telefone ao aparelho'));
    expect(nativo.devolverPapelDiscador).toHaveBeenCalledTimes(1);
  });

  // Para a demonstração (pitch): uma mensagem de golpe sintética passa pelo caminho real (regras,
  // bloqueio, registro para a família), sem precisar de uma conversa de verdade no WhatsApp.
  it('"Simular golpe no WhatsApp" analisa uma mensagem sintética e volta para o início', async () => {
    await render(<Demo />);
    await fireEvent.press(await screen.findByText('Simular golpe no WhatsApp'));
    expect(analisarMensagens).toHaveBeenCalledTimes(1);
    const [pedido, acoes] = (analisarMensagens as jest.Mock).mock.calls[0];
    expect(pedido.novas).toHaveLength(1);
    expect(pedido.novas[0]).toMatch(/mudei de número/);
    expect(pedido.contexto).toEqual(pedido.novas);
    expect(pedido.chaves).toHaveLength(1);
    expect(typeof acoes.bloquear).toBe('function');
    expect(typeof acoes.registrar).toBe('function');
    expect(router.replace).toHaveBeenCalledWith('/inicio');
  });
});
