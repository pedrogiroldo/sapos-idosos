import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';

import Golpe from '../app/golpe';
import { guardarResultado } from '../src/ultimoResultado';
import { verificar } from '../src/verificador';

jest.mock('expo-router', () => ({ router: { replace: jest.fn(), push: jest.fn() } }));
jest.mock('../src/verificador', () => ({ verificar: jest.fn() }));
jest.mock('../src/ultimoResultado', () => ({ guardarResultado: jest.fn() }));

const CASO_BASE =
  'Oi mãe, troquei de número. Salva esse. Consegue fazer um Pix de R$ 1.800 pra mim? É urgente, te devolvo amanhã.';
const RESULTADO = {
  veredito: 'golpe',
  tipo: 'falso_parente',
  frase: 'Não faça o Pix.',
  motivos: ['Número novo pedindo dinheiro'],
  origem: 'regras',
};

const mock = (f: unknown) => f as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mock(verificar).mockResolvedValue(RESULTADO);
});

describe('tela "Isso é golpe?"', () => {
  it('mostra o título, a frase do mockup e o campo', async () => {
    await render(<Golpe />);
    expect(screen.getByText('Isso é golpe?')).toBeTruthy();
    expect(screen.getByText('Cole aqui a mensagem que você achou estranha. Eu olho para você.')).toBeTruthy();
    expect(screen.getByLabelText('Mensagem')).toBeTruthy();
    expect(screen.queryByText('Mandar uma foto da tela')).toBeNull();
  });

  it('usa texto de pelo menos 17px', async () => {
    await render(<Golpe />);
    for (const texto of ['Isso é golpe?', 'Ver se é golpe', 'Voltar ao início']) {
      expect(StyleSheet.flatten(screen.getByText(texto).props.style).fontSize).toBeGreaterThanOrEqual(17);
    }
  });

  it.each(['', '   \n  '])('botão desativado com o campo "%s"', async (texto) => {
    await render(<Golpe />);
    await fireEvent.changeText(screen.getByLabelText('Mensagem'), texto);
    await fireEvent.press(screen.getByRole('button', { name: 'Ver se é golpe' }));
    expect(verificar).not.toHaveBeenCalled();
  });

  it('verifica, guarda o resultado e vai ao veredito', async () => {
    await render(<Golpe />);
    await fireEvent.changeText(screen.getByLabelText('Mensagem'), CASO_BASE);
    const botao = screen.getByRole('button', { name: 'Ver se é golpe' });
    expect(StyleSheet.flatten(botao.props.style).minHeight).toBeGreaterThanOrEqual(64);
    await fireEvent.press(botao);
    expect(verificar).toHaveBeenCalledWith(CASO_BASE);
    expect(guardarResultado).toHaveBeenCalledWith(RESULTADO);
    expect(router.push).toHaveBeenCalledWith('/veredito');
  });

  it('toque duplo chama a verificação uma vez só', async () => {
    let terminar: (r: unknown) => void = () => undefined;
    mock(verificar).mockReturnValue(new Promise((resolver) => (terminar = resolver)));
    await render(<Golpe />);
    await fireEvent.changeText(screen.getByLabelText('Mensagem'), CASO_BASE);
    await fireEvent.press(screen.getByRole('button', { name: 'Ver se é golpe' }));
    expect(screen.getByText('Estou olhando…')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Estou olhando…' }));
    await act(async () => terminar(RESULTADO));
    expect(verificar).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  it('"Voltar ao início" tem 64px e volta para /inicio', async () => {
    await render(<Golpe />);
    const botao = screen.getByRole('button', { name: 'Voltar ao início' });
    expect(StyleSheet.flatten(botao.props.style).minHeight).toBeGreaterThanOrEqual(64);
    await fireEvent.press(botao);
    expect(router.replace).toHaveBeenCalledWith('/inicio');
  });
});
