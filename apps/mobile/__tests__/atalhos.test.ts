import { router } from 'expo-router';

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

it('vídeo abre a câmera de vídeo', async () => {
  startActivityAsync.mockResolvedValue({});
  expect(await abrir('video')).toBe(true);
  expect(startActivityAsync).toHaveBeenCalledWith('android.media.action.VIDEO_CAMERA');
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
