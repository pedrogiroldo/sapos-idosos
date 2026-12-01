import { fireEvent, render, screen } from '@testing-library/react-native';

import Index from '../app/index';
import EscolhaModo from '../app/modo';
import { escolherModo, lerModo, lerPareado } from '../src/modo';

const mockRedirect = jest.fn();
const mockRecomecar = jest.fn();
jest.mock('../src/recomecar', () => ({ useRecomecar: () => mockRecomecar }));
jest.mock('expo-router', () => ({
  router: { replace: jest.fn() },
  Redirect: ({ href }: { href: string }) => {
    mockRedirect(href);
    return null;
  },
}));
jest.mock('../src/modo', () => ({ escolherModo: jest.fn(async () => undefined), lerModo: jest.fn(), lerPareado: jest.fn() }));

const m = (f: unknown) => f as jest.Mock;

beforeEach(() => jest.clearAllMocks());

describe('escolha do modo', () => {
  it('"quem vou proteger" grava o modo idoso e mostra o código', async () => {
    await render(<EscolhaModo />);
    await fireEvent.press(screen.getByText('Este celular é de quem vou proteger'));
    expect(escolherModo).toHaveBeenCalledWith('idoso');
    expect(mockRecomecar).toHaveBeenCalledWith('parear-idoso');
  });

  it('"acompanhar alguém" grava o modo responsável e vai parear', async () => {
    await render(<EscolhaModo />);
    await fireEvent.press(screen.getByText('Vou acompanhar alguém'));
    expect(escolherModo).toHaveBeenCalledWith('responsavel');
    expect(mockRecomecar).toHaveBeenCalledWith('familia');
  });
});

describe('rota inicial', () => {
  it.each([
    [null, false, '/modo'],
    ['idoso', false, '/parear?primeira=1'],
    ['idoso', true, '/inicio'],
    ['responsavel', false, '/familia'],
  ])('modo %s, pareado %s vai para %s', async (modo, pareado, destino) => {
    m(lerModo).mockResolvedValue(modo);
    m(lerPareado).mockResolvedValue(pareado);
    await render(<Index />);
    await screen.findByTestId('rota-inicial-pronta');
    expect(mockRedirect).toHaveBeenCalledWith(destino);
  });
});
