import * as IntentLauncher from 'expo-intent-launcher';
import { Linking, PermissionsAndroid } from 'react-native';

import { ehTelefonePadrao, ligarComoTelefone } from '../modules/protecao-android';
import { ehEmergencia } from './textos';

const CALL_PHONE = PermissionsAndroid.PERMISSIONS.CALL_PHONE;

async function temPermissaoDeLigar(): Promise<boolean> {
  if (await PermissionsAndroid.check(CALL_PHONE)) return true;
  return (await PermissionsAndroid.request(CALL_PHONE)) === PermissionsAndroid.RESULTS.GRANTED;
}

/**
 * Liga direto quando o app tem a permissão; sem ela (ou se falhar) abre o discador.
 * Emergência sempre passa pelo discador.
 *
 * Sendo o Telefone padrão, qualquer número (emergência inclusive) liga pelo Telecom: o discador
 * do sistema (`ACTION_DIAL`) cairia no nosso próprio teclado. Se não ligar, rejeita `nao-ligou`.
 *
 * O número é limpo antes: só ficam dígitos, `*`, `#` e `+`. A emergência é checada nos
 * dígitos puros, então "(190)" e " 190 " também vão para o discador.
 *
 * Só rejeita se o próprio discador do sistema falhar ou, sendo o Telefone padrão, se o Android
 * não aceitar a ligação (`nao-ligou`); quem chama deve tratar o erro.
 */
export async function ligar(numero: string): Promise<void> {
  const limpo = numero.replace(/[^\d*#+]/g, '');
  if (ehTelefonePadrao()) {
    // Sem CALL_PHONE o Telecom recusa e ligarComoTelefone devolve false: vira 'nao-ligou'.
    await temPermissaoDeLigar().catch(() => false);
    if (!ligarComoTelefone(limpo)) throw new Error('nao-ligou');
    return;
  }
  // `#` precisa ir codificado, senão o Android trata como fragmento e corta o código.
  const url = `tel:${limpo.replace(/#/g, '%23')}`;
  if (ehEmergencia(limpo.replace(/\D/g, ''))) {
    await Linking.openURL(url);
    return;
  }
  try {
    if (await temPermissaoDeLigar()) {
      await IntentLauncher.startActivityAsync('android.intent.action.CALL', { data: url });
      return;
    }
  } catch {
    // cai no discador abaixo
  }
  await Linking.openURL(url);
}
