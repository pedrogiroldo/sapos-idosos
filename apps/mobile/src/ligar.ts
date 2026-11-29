import * as IntentLauncher from 'expo-intent-launcher';
import { Linking, PermissionsAndroid } from 'react-native';

import { ehEmergencia } from './textos';

const CALL_PHONE = PermissionsAndroid.PERMISSIONS.CALL_PHONE;

async function temPermissaoDeLigar(): Promise<boolean> {
  if (await PermissionsAndroid.check(CALL_PHONE)) return true;
  return (await PermissionsAndroid.request(CALL_PHONE)) === PermissionsAndroid.RESULTS.GRANTED;
}

/**
 * Liga direto quando o app tem a permissão; sem ela (ou se falhar) abre o discador.
 * Emergência sempre passa pelo discador.
 */
export async function ligar(numero: string): Promise<void> {
  const url = `tel:${numero}`;
  if (ehEmergencia(numero)) {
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
