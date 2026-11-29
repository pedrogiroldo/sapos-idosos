import { router } from 'expo-router';
import { Linking } from 'react-native';

import * as nativo from '../modules/protecao-android';

import { atalhos } from '../src/atalhos';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-intent-launcher', () => ({ startActivityAsync: jest.fn() }));
jest.mock('../modules/protecao-android', () => ({ abrirApp: jest.fn() }));

const { startActivityAsync } = jest.requireMock('expo-intent-launcher') as {
  startActivityAsync: jest.Mock;
};
const abrir = (id: string) => atalhos.find((a) => a.id === id)!.abrir();

beforeEach(() => jest.clearAllMocks());

it('tem os seis atalhos na ordem, com rótulos e cores', () => {
  expect(atalhos.map((a) => [a.id, a.rotulo, a.cor])).toEqual([
    ['ligar', 'Ligar', 'fnLigar'],
    ['whatsapp', 'WhatsApp', 'fnMensagens'],
    ['foto', 'Tirar foto', 'fnCamera'],
    ['video', 'Gravar vídeo', 'fnVideo'],
    ['galeria', 'Ver fotos', 'fnFotos'],
    ['alarmes', 'Alarmes', 'fnAlarmes'],
  ]);
});

it('cada atalho tem o nome para o aviso', () => {
  expect(atalhos.map((a) => [a.id, a.nomeNoAviso])).toEqual([
    ['ligar', 'os contatos'],
    ['whatsapp', 'o WhatsApp'],
    ['foto', 'a câmera'],
    ['video', 'a câmera'],
    ['galeria', 'a galeria'],
    ['alarmes', 'o relógio'],
  ]);
});

it('foto abre a câmera em modo foto', async () => {
  startActivityAsync.mockResolvedValue({});
  expect(await abrir('foto')).toBe(true);
  expect(startActivityAsync).toHaveBeenCalledWith('android.media.action.STILL_IMAGE_CAMERA');
});

it('vídeo abre a câmera de vídeo', async () => {
  startActivityAsync.mockResolvedValue({});
  expect(await abrir('video')).toBe(true);
  expect(startActivityAsync).toHaveBeenCalledWith('android.media.action.VIDEO_CAPTURE');
});

it('alarmes abre a lista de alarmes', async () => {
  startActivityAsync.mockResolvedValue({});
  expect(await abrir('alarmes')).toBe(true);
  expect(startActivityAsync).toHaveBeenCalledWith('android.intent.action.SHOW_ALARMS');
});

it('quando o intent rejeita, abrir() resolve false', async () => {
  startActivityAsync.mockRejectedValue(new Error('sem app'));
  expect(await abrir('alarmes')).toBe(false);
  expect(await abrir('foto')).toBe(false);
});

it('ligar vai para /contatos', async () => {
  expect(await abrir('ligar')).toBe(true);
  expect(router.push).toHaveBeenCalledWith('/contatos');
});

it('WhatsApp abre o app pelo pacote quando instalado', async () => {
  (nativo.abrirApp as jest.Mock).mockReturnValue(true);
  const url = jest.spyOn(Linking, 'openURL').mockResolvedValue();
  expect(await abrir('whatsapp')).toBe(true);
  expect(nativo.abrirApp).toHaveBeenCalledWith('com.whatsapp');
  expect(url).not.toHaveBeenCalled();
});

it('WhatsApp abre a Play Store quando não instalado', async () => {
  (nativo.abrirApp as jest.Mock).mockReturnValue(false);
  const url = jest.spyOn(Linking, 'openURL').mockResolvedValue();
  await abrir('whatsapp');
  expect(url).toHaveBeenCalledWith('market://details?id=com.whatsapp');
});

it('WhatsApp resolve false quando abrirApp lança e a Play Store rejeita', async () => {
  (nativo.abrirApp as jest.Mock).mockImplementation(() => {
    throw new Error('nativo');
  });
  jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('sem loja'));
  expect(await abrir('whatsapp')).toBe(false);
});

it('galeria abre o app de galeria pelo intent', async () => {
  startActivityAsync.mockResolvedValue({});
  await abrir('galeria');
  expect(startActivityAsync).toHaveBeenCalledWith('android.intent.action.MAIN', {
    category: 'android.intent.category.APP_GALLERY',
  });
});
