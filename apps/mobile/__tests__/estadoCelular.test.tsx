import { act, renderHook } from '@testing-library/react-native';

import * as nativo from '../modules/protecao-android';
import { BATERIA_FRACA, useEstadoCelular } from '../src/estadoCelular';

let aoMudarBateria: (e: { batteryLevel: number }) => void = () => undefined;
let aoMudarRede: (e: { isConnected: boolean | null; type: string }) => void = () => undefined;
jest.mock('expo-battery', () => ({
  getBatteryLevelAsync: jest.fn(),
  addBatteryLevelListener: jest.fn((f) => {
    aoMudarBateria = f;
    return { remove: jest.fn() };
  }),
}));
jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn((f) => {
    aoMudarRede = f;
    return jest.fn();
  }),
}));
jest.mock('../modules/protecao-android', () => ({ nivelSinal: jest.fn() }));

const { getBatteryLevelAsync } = jest.requireMock('expo-battery');

beforeEach(() => {
  jest.clearAllMocks();
  getBatteryLevelAsync.mockResolvedValue(0.42);
  (nativo.nivelSinal as jest.Mock).mockReturnValue(3);
});

it('BATERIA_FRACA é 15', () => expect(BATERIA_FRACA).toBe(15));

it('lê bateria, sinal e internet', async () => {
  const { result } = await renderHook(() => useEstadoCelular());
  await act(async () => aoMudarRede({ isConnected: true, type: 'wifi' }));
  expect(result.current).toEqual({ bateria: 42, internet: 'wifi', sinal: 3 });
});

it('atualiza com os eventos e distingue dados e nenhuma', async () => {
  const { result } = await renderHook(() => useEstadoCelular());
  await act(async () => aoMudarBateria({ batteryLevel: 0.15 }));
  expect(result.current.bateria).toBe(15);
  await act(async () => aoMudarRede({ isConnected: true, type: 'cellular' }));
  expect(result.current.internet).toBe('dados');
  await act(async () => aoMudarRede({ isConnected: false, type: 'none' }));
  expect(result.current.internet).toBe('nenhuma');
});

it('sinal -1 vira null', async () => {
  (nativo.nivelSinal as jest.Mock).mockReturnValue(-1);
  const { result } = await renderHook(() => useEstadoCelular());
  expect(result.current.sinal).toBeNull();
});

it('nivelSinal que lança vira null, sem quebrar', async () => {
  (nativo.nivelSinal as jest.Mock).mockImplementation(() => {
    throw new Error('sem permissão');
  });
  const { result } = await renderHook(() => useEstadoCelular());
  expect(result.current.sinal).toBeNull();
});
