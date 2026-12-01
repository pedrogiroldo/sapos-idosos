// Última configuração que a família mandou. A tela inicial (#3) lê daqui.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { esquemaConfigIdoso, type ConfigIdoso } from '@sapos/contratos';

import { avisarConfig } from './avisoConfig';

/** A tela inicial assina para trocar os botões assim que chega uma configuração nova da família. */
export { assinarConfig } from './avisoConfig';

const CHAVE = 'config_idoso';

export async function lerConfigLocal(): Promise<ConfigIdoso | null> {
  try {
    const texto = await AsyncStorage.getItem(CHAVE);
    if (!texto) return null;
    const lida = esquemaConfigIdoso.safeParse(JSON.parse(texto));
    return lida.success ? lida.data : null;
  } catch {
    return null;
  }
}

export async function gravarConfigLocal(config: ConfigIdoso): Promise<void> {
  await AsyncStorage.setItem(CHAVE, JSON.stringify(config));
  avisarConfig(config);
}
