// Ponto de entrada: registra a análise em segundo plano antes de subir o expo-router.
import { AppRegistry } from 'react-native';

import { bloquear, enfileirarEvento, mostrarAlertaMensagem } from './modules/protecao-android';
import { analisarMensagens } from './src/analisarMensagens';

AppRegistry.registerHeadlessTask('AnalisarMensagens', () => (dados) =>
  analisarMensagens(dados, {
    notificar: mostrarAlertaMensagem,
    bloquear,
    registrar: enfileirarEvento,
    agora: Date.now,
  }),
);

import 'expo-router/entry';
