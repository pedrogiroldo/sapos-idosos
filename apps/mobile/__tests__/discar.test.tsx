import { fireEvent, render, screen } from '@testing-library/react-native';
import { useLocalSearchParams } from 'expo-router';

import Discar from '../app/discar';
import { ligar } from '../modules/protecao-android';

jest.mock('../modules/protecao-android', () => ({ ligar: jest.fn() }));
jest.mock('expo-router', () => ({ router: { replace: jest.fn() }, useLocalSearchParams: jest.fn() }));

const params = useLocalSearchParams as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  params.mockReturnValue({});
});

describe('teclado do discador', () => {
  it('mostra o que foi digitado', async () => {
    await render(<Discar />);
    for (const d of '190') await fireEvent.press(screen.getByTestId(`tecla-${d}`));
    expect(screen.getByText('190')).toBeTruthy();
  });

  it('"Apagar" remove o último dígito', async () => {
    await render(<Discar />);
    for (const d of '19') await fireEvent.press(screen.getByTestId(`tecla-${d}`));
    await fireEvent.press(screen.getByText('Apagar'));
    expect(screen.getByTestId('numero-digitado')).toHaveTextContent('1');
    expect(screen.queryByText('19')).toBeNull();
  });

  it('"Ligar" vazio não liga', async () => {
    await render(<Discar />);
    await fireEvent.press(screen.getByText('Ligar'));
    expect(ligar).not.toHaveBeenCalled();
  });

  it('"Ligar" liga para o número digitado', async () => {
    await render(<Discar />);
    for (const d of '11988880001') await fireEvent.press(screen.getByTestId(`tecla-${d}`));
    await fireEvent.press(screen.getByText('Ligar'));
    expect(ligar).toHaveBeenCalledWith('11988880001');
  });

  it('abre já com o número vindo de tel:', async () => {
    params.mockReturnValue({ numero: '11988880001' });
    await render(<Discar />);
    expect(screen.getByText('11988880001')).toBeTruthy();
    await fireEvent.press(screen.getByText('Ligar'));
    expect(ligar).toHaveBeenCalledWith('11988880001');
  });
});
