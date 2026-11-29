// Ponto de entrada: registra a análise em segundo plano antes de subir o expo-router.
import { AppRegistry } from 'react-native';

import { mostrarAlertaMensagem } from './modules/protecao-android';
import { analisarMensagens } from './src/analisarMensagens';

AppRegistry.registerHeadlessTask('AnalisarMensagens', () => (dados) =>
  analisarMensagens(dados, {
    notificar: mostrarAlertaMensagem,
    // O bloqueio entra numa próxima etapa; por enquanto o golpe só notifica.
    bloquear: () => undefined,
    agora: Date.now,
  }),
);

import 'expo-router/entry';
