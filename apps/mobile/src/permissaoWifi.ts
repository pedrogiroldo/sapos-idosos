import { PermissionsAndroid, Platform, type Permission } from 'react-native';

/** Android 13+: NEARBY_WIFI_DEVICES. Antes disso o Android só entrega as redes com a localização. */
export async function pedirPermissaoWifi(): Promise<boolean> {
  const permissao = (
    Number(Platform.Version) >= 33
      ? 'android.permission.NEARBY_WIFI_DEVICES'
      : PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
  ) as Permission;
  try {
    if (await PermissionsAndroid.check(permissao)) return true;
    return (await PermissionsAndroid.request(permissao)) === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
}
