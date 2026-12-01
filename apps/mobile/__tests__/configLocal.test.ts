import { configPadrao } from '@sapos/contratos';

import { assinarConfig, gravarConfigLocal } from '../src/configLocal';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('assinarConfig', () => {
  it('avisa quem assina quando chega uma configuração nova', async () => {
    const ouvinte = jest.fn();
    const cancelar = assinarConfig(ouvinte);
    const config = { ...configPadrao('avisar'), funcoes: ['ligar' as const] };
    await gravarConfigLocal(config);
    expect(ouvinte).toHaveBeenCalledWith(config);
    cancelar();
    await gravarConfigLocal(config);
    expect(ouvinte).toHaveBeenCalledTimes(1);
  });
});
