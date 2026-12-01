import { PermissionsAndroid, Platform } from 'react-native';

import { pedirPermissaoWifi } from '../src/permissaoWifi';

const FINA = 'android.permission.ACCESS_FINE_LOCATION';
const PERTO = 'android.permission.NEARBY_WIFI_DEVICES';

function versao(v: number) {
  Object.defineProperty(Platform, 'Version', { get: () => v, configurable: true });
}

describe('pedirPermissaoWifi', () => {
  let check: jest.SpyInstance;
  let requestMultiple: jest.SpyInstance;

  beforeEach(() => {
    check = jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(false);
    requestMultiple = jest.spyOn(PermissionsAndroid, 'requestMultiple');
  });
  afterEach(() => jest.restoreAllMocks());

  it('Android 13+ pede localização junto com dispositivos por perto (o scan exige localização)', async () => {
    versao(36);
    requestMultiple.mockResolvedValue({ [FINA]: 'granted', [PERTO]: 'granted' });
    await expect(pedirPermissaoWifi()).resolves.toBe(true);
    expect(requestMultiple).toHaveBeenCalledWith([FINA, PERTO]);
  });

  it('Android 13+ sem localização não procura redes', async () => {
    versao(36);
    requestMultiple.mockResolvedValue({ [FINA]: 'denied', [PERTO]: 'granted' });
    await expect(pedirPermissaoWifi()).resolves.toBe(false);
  });

  it('Android 12 ou antes pede só a localização', async () => {
    versao(31);
    requestMultiple.mockResolvedValue({ [FINA]: 'granted' });
    await expect(pedirPermissaoWifi()).resolves.toBe(true);
    expect(requestMultiple).toHaveBeenCalledWith([FINA]);
  });

  it('com tudo já concedido não pergunta de novo', async () => {
    versao(36);
    check.mockResolvedValue(true);
    await expect(pedirPermissaoWifi()).resolves.toBe(true);
    expect(requestMultiple).not.toHaveBeenCalled();
  });
});
