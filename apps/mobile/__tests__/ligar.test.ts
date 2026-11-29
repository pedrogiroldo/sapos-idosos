import * as IntentLauncher from 'expo-intent-launcher';
import { Linking, PermissionsAndroid } from 'react-native';

import { ligar } from '../src/ligar';

jest.mock('expo-intent-launcher', () => ({ startActivityAsync: jest.fn() }));

const iniciar = IntentLauncher.startActivityAsync as jest.Mock;
const verificar = jest.spyOn(PermissionsAndroid, 'check');
const pedir = jest.spyOn(PermissionsAndroid, 'request');
const abrirUrl = jest.spyOn(Linking, 'openURL');

beforeEach(() => {
  jest.clearAllMocks();
  iniciar.mockResolvedValue(undefined);
  abrirUrl.mockResolvedValue(undefined as never);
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
});
