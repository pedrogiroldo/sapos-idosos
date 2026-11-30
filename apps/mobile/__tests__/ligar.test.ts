import * as IntentLauncher from 'expo-intent-launcher';
import { Linking, PermissionsAndroid } from 'react-native';

import * as nativo from '../modules/protecao-android';
import { ligar } from '../src/ligar';

jest.mock('expo-intent-launcher', () => ({ startActivityAsync: jest.fn() }));
jest.mock('../modules/protecao-android', () => ({
  ehTelefonePadrao: jest.fn(),
  ligarComoTelefone: jest.fn(),
}));

const iniciar = IntentLauncher.startActivityAsync as jest.Mock;
const verificar = jest.spyOn(PermissionsAndroid, 'check');
const pedir = jest.spyOn(PermissionsAndroid, 'request');
const abrirUrl = jest.spyOn(Linking, 'openURL');

beforeEach(() => {
  jest.resetAllMocks();
  verificar.mockResolvedValue(false);
  pedir.mockResolvedValue('denied');
  iniciar.mockResolvedValue(undefined);
  abrirUrl.mockResolvedValue(undefined as never);
  (nativo.ehTelefonePadrao as jest.Mock).mockReturnValue(false);
  (nativo.ligarComoTelefone as jest.Mock).mockReturnValue(true);
});

describe('ligar como Telefone padrão', () => {
  beforeEach(() => (nativo.ehTelefonePadrao as jest.Mock).mockReturnValue(true));

  it('telefone padrão liga direto', async () => {
    verificar.mockResolvedValue(true);
    await ligar('11987654321');
    expect(nativo.ligarComoTelefone).toHaveBeenCalledWith('11987654321');
    expect(iniciar).not.toHaveBeenCalled();
    expect(abrirUrl).not.toHaveBeenCalled();
  });

  it('telefone padrão liga emergência direto', async () => {
    verificar.mockResolvedValue(true);
    await ligar('(190)');
    expect(nativo.ligarComoTelefone).toHaveBeenCalledWith('190');
    expect(iniciar).not.toHaveBeenCalled();
    expect(abrirUrl).not.toHaveBeenCalled();
  });

  it('pede CALL_PHONE se faltar', async () => {
    verificar.mockResolvedValue(false);
    pedir.mockResolvedValue('granted');
    await ligar('11987654321');
    expect(pedir).toHaveBeenCalled();
    expect(nativo.ligarComoTelefone).toHaveBeenCalledWith('11987654321');
  });

  it('com CALL_PHONE negada ainda chama ligarComoTelefone', async () => {
    verificar.mockResolvedValue(false);
    pedir.mockResolvedValue('denied');
    await ligar('11987654321');
    expect(nativo.ligarComoTelefone).toHaveBeenCalledWith('11987654321');
  });

  it('com CALL_PHONE negada e ligarComoTelefone devolvendo false rejeita', async () => {
    verificar.mockResolvedValue(false);
    pedir.mockResolvedValue('denied');
    (nativo.ligarComoTelefone as jest.Mock).mockReturnValue(false);
    await expect(ligar('11987654321')).rejects.toThrow('nao-ligou');
  });

  it('telefone padrão que não liga rejeita', async () => {
    verificar.mockResolvedValue(true);
    (nativo.ligarComoTelefone as jest.Mock).mockReturnValue(false);
    await expect(ligar('11987654321')).rejects.toThrow('nao-ligou');
    expect(abrirUrl).not.toHaveBeenCalled();
  });
});

describe('ligar', () => {
  it('emergência usa o discador', async () => {
    await ligar('190');
    expect(abrirUrl).toHaveBeenCalledWith('tel:190');
    expect(iniciar).not.toHaveBeenCalled();
  });

  it('com permissão liga direto', async () => {
    verificar.mockResolvedValue(true);
    await ligar('11987654321');
    expect(iniciar).toHaveBeenCalledWith('android.intent.action.CALL', { data: 'tel:11987654321' });
    expect(abrirUrl).not.toHaveBeenCalled();
  });

  it('pede a permissão na primeira vez', async () => {
    verificar.mockResolvedValue(false);
    pedir.mockResolvedValue('granted');
    await ligar('11987654321');
    expect(pedir).toHaveBeenCalled();
    expect(iniciar).toHaveBeenCalledWith('android.intent.action.CALL', { data: 'tel:11987654321' });
  });

  it('sem permissão cai no discador', async () => {
    verificar.mockResolvedValue(false);
    pedir.mockResolvedValue('denied');
    await ligar('11987654321');
    expect(iniciar).not.toHaveBeenCalled();
    expect(abrirUrl).toHaveBeenCalledWith('tel:11987654321');
  });

  it('erro ao ligar cai no discador', async () => {
    verificar.mockResolvedValue(true);
    iniciar.mockRejectedValue(new Error('falhou'));
    await ligar('11987654321');
    expect(abrirUrl).toHaveBeenCalledWith('tel:11987654321');
  });

  it('emergência não consulta nem pede permissão', async () => {
    await ligar('190');
    expect(verificar).not.toHaveBeenCalled();
    expect(pedir).not.toHaveBeenCalled();
  });

  it.each(['100', '188'])('%s vai para o discador', async (numero) => {
    await ligar(numero);
    expect(abrirUrl).toHaveBeenCalledWith(`tel:${numero}`);
    expect(iniciar).not.toHaveBeenCalled();
  });

  it.each(['(190)', ' 190 ', '1-9-0'])('emergência escrita como "%s" ainda vai para o discador', async (numero) => {
    await ligar(numero);
    expect(abrirUrl).toHaveBeenCalledWith('tel:190');
    expect(iniciar).not.toHaveBeenCalled();
    expect(verificar).not.toHaveBeenCalled();
  });

  it('limpa o número antes de ligar', async () => {
    verificar.mockResolvedValue(true);
    await ligar('(11) 98765-4321');
    expect(iniciar).toHaveBeenCalledWith('android.intent.action.CALL', { data: 'tel:11987654321' });
  });

  it('codifica # como %23 para não truncar o código', async () => {
    verificar.mockResolvedValue(true);
    await ligar('*144#');
    expect(iniciar).toHaveBeenCalledWith('android.intent.action.CALL', { data: 'tel:*144%23' });
  });

  it('codifica # também no discador de reserva', async () => {
    verificar.mockResolvedValue(false);
    pedir.mockResolvedValue('denied');
    await ligar('*144#');
    expect(abrirUrl).toHaveBeenCalledWith('tel:*144%23');
  });

  it('check lançando erro cai no discador', async () => {
    verificar.mockRejectedValue(new Error('falhou'));
    await ligar('11987654321');
    expect(iniciar).not.toHaveBeenCalled();
    expect(abrirUrl).toHaveBeenCalledWith('tel:11987654321');
  });

  it('request lançando erro cai no discador', async () => {
    verificar.mockResolvedValue(false);
    pedir.mockRejectedValue(new Error('falhou'));
    await ligar('11987654321');
    expect(iniciar).not.toHaveBeenCalled();
    expect(abrirUrl).toHaveBeenCalledWith('tel:11987654321');
  });
});
