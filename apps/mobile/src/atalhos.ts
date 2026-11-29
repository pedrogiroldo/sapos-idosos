import { router } from 'expo-router';
import * as IntentLauncher from 'expo-intent-launcher';
import { Linking } from 'react-native';

import { abrirApp } from '../modules/protecao-android';
import type { senior } from './temaSenior';

export type AtalhoId = 'ligar' | 'whatsapp' | 'foto' | 'video' | 'galeria' | 'alarmes';
export type Atalho = {
  id: AtalhoId;
  rotulo: string;
  /** Como o aviso "Não deu para abrir …" chama o app (com artigo). */
  nomeNoAviso: string;
  cor: keyof typeof senior.cor;
  /** Devolve false quando nada abriu; nunca lança. */
  abrir(): Promise<boolean>;
};

const PLAY_STORE_WHATSAPP = 'market://details?id=com.whatsapp';

// Transforma qualquer falha em false, para a tela poder avisar.
function seguro(acao: () => Promise<void> | void): () => Promise<boolean> {
  return async () => {
    try {
      await acao();
      return true;
    } catch {
      return false;
    }
  };
}

// Abre o WhatsApp pelo pacote: o link whatsapp://send sem número dá erro dentro do próprio WhatsApp.
async function abrirWhatsapp() {
  if (!abrirApp('com.whatsapp')) {
    await Linking.openURL(PLAY_STORE_WHATSAPP);
  }
}

export const atalhos: Atalho[] = [
  {
    id: 'ligar',
    rotulo: 'Ligar',
    nomeNoAviso: 'os contatos',
    cor: 'fnLigar',
    abrir: seguro(() => router.push('/contatos')),
  },
  { id: 'whatsapp', rotulo: 'WhatsApp', nomeNoAviso: 'o WhatsApp', cor: 'fnMensagens', abrir: seguro(abrirWhatsapp) },
  {
    id: 'foto',
    rotulo: 'Tirar foto',
    nomeNoAviso: 'a câmera',
    cor: 'fnCamera',
    abrir: seguro(async () => {
      await IntentLauncher.startActivityAsync('android.media.action.STILL_IMAGE_CAMERA');
    }),
  },
  {
    id: 'video',
    rotulo: 'Gravar vídeo',
    nomeNoAviso: 'a câmera',
    cor: 'fnVideo',
    abrir: seguro(async () => {
      // VIDEO_CAPTURE, não VIDEO_CAMERA: no Samsung o VIDEO_CAMERA abre a câmera em modo foto.
      await IntentLauncher.startActivityAsync('android.media.action.VIDEO_CAPTURE');
    }),
  },
  {
    id: 'galeria',
    rotulo: 'Ver fotos',
    nomeNoAviso: 'a galeria',
    cor: 'fnFotos',
    // ACTION_MAIN + APP_GALLERY abre o app de galeria do aparelho (VIEW image/* sem dado não abre nada).
    abrir: seguro(async () => {
      await IntentLauncher.startActivityAsync('android.intent.action.MAIN', {
        category: 'android.intent.category.APP_GALLERY',
      });
    }),
  },
  {
    id: 'alarmes',
    rotulo: 'Alarmes',
    nomeNoAviso: 'o relógio',
    cor: 'fnAlarmes',
    abrir: seguro(async () => {
      await IntentLauncher.startActivityAsync('android.intent.action.SHOW_ALARMS');
    }),
  },
];
