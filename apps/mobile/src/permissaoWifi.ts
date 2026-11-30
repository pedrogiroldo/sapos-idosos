import { PermissionsAndroid, Platform, type Permission } from 'react-native';

const FINA = PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION as Permission;
const PERTO = 'android.permission.NEARBY_WIFI_DEVICES' as Permission;

/**
 * O scan de redes (startScan e getScanResults) exige a localização em todas as versões: no Galaxy
 * A55 com Android 16, só NEARBY_WIFI_DEVICES dá "UID has no location permission". No Android 13+
 * pede também NEARBY_WIFI_DEVICES, usado para salvar a rede.
 */
export async function pedirPermissaoWifi(): Promise<boolean> {
  const permissoes = Number(Platform.Version) >= 33 ? [FINA, PERTO] : [FINA];
  try {
    const jaTem = await Promise.all(permissoes.map((p) => PermissionsAndroid.check(p)));
    if (jaTem.every(Boolean)) return true;
    const respostas = await PermissionsAndroid.requestMultiple(permissoes);
    return permissoes.every((p) => respostas[p] === PermissionsAndroid.RESULTS.GRANTED);
  } catch {
    return false;
  }
}
