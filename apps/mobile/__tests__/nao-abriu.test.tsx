import { fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import NaoAbriu from '../app/nao-abriu';

jest.mock('expo-router', () => ({
  router: { back: jest.fn() },
  useLocalSearchParams: jest.fn(),
}));

const params = (p: object) => (useLocalSearchParams as jest.Mock).mockReturnValue(p);

beforeEach(() => jest.clearAllMocks());

it('mostra o nome do aviso como veio', async () => {
  params({ app: 'a galeria' });
  await render(<NaoAbriu />);
  expect(screen.getByText('Não deu para abrir a galeria')).toBeTruthy();
});

it('preserva maiúsculas do nome', async () => {
  params({ app: 'o WhatsApp' });
  await render(<NaoAbriu />);
  expect(screen.getByText('Não deu para abrir o WhatsApp')).toBeTruthy();
});

it('sem app mostra só "Não deu para abrir"', async () => {
  params({});
  await render(<NaoAbriu />);
  expect(screen.getByText('Não deu para abrir')).toBeTruthy();
});

it('Voltar chama router.back()', async () => {
  params({ app: 'a galeria' });
  await render(<NaoAbriu />);
  await fireEvent.press(screen.getByText('Voltar'));
  expect(router.back).toHaveBeenCalled();
});
