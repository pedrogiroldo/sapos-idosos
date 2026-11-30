import { fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Linking, StyleSheet } from 'react-native';

import Veredito from '../app/veredito';

jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn() },
  useLocalSearchParams: jest.fn(),
}));
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Warning: 'warning' },
}));

const mock = (f: unknown) => f as jest.Mock;
// O veredito chega pelo link da notificação: saposidosos://veredito?r=<JSON>.
const comResultado = (r: unknown) => mock(useLocalSearchParams).mockReturnValue({ r: JSON.stringify(r) });

const GOLPE = {
  veredito: 'golpe',
  tipo: 'falso_parente',
  frase: 'Não faça o Pix. Ligue para o seu filho no número de sempre e pergunte se foi ele.',
  motivos: ['Número novo pedindo dinheiro', 'Pressa para você não pensar', 'Promessa de devolver amanhã'],
  origem: 'regras',
};
const SEM_CERTEZA = {
  veredito: 'sem_certeza',
  frase: 'Não deu para ter certeza. Pergunte para a família antes de fazer qualquer coisa.',
  motivos: [],
  origem: 'regras',
};
const PARECE_SEGURO = {
  veredito: 'parece_seguro',
  frase: 'Parece uma mensagem comum.',
  motivos: ['Não pede dinheiro nem código'],
  origem: 'ia',
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
});

describe('tela de veredito', () => {
  it('golpe: título, motivos, frase e "Já fiz o Pix"; sem aviso à família', async () => {
    comResultado(GOLPE);
    await render(<Veredito />);
    expect(screen.getByText('Pare. É golpe.')).toBeTruthy();
    for (const motivo of GOLPE.motivos) expect(screen.getByText(motivo)).toBeTruthy();
    expect(screen.getByText(GOLPE.frase)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Já fiz o Pix' })).toBeTruthy();
    expect(screen.queryByText(/recebeu um aviso/)).toBeNull();
  });

  it('"Já fiz o Pix" troca a frase pela orientação do banco', async () => {
    comResultado(GOLPE);
    await render(<Veredito />);
    await fireEvent.press(screen.getByRole('button', { name: 'Já fiz o Pix' }));
    expect(screen.getByText('Ligue agora para o seu banco e conte o que aconteceu. Depois, avise a família.')).toBeTruthy();
    expect(screen.queryByText(GOLPE.frase)).toBeNull();
  });

  // O link vem de fora do app (qualquer site ou app pode abrir saposidosos://veredito):
  // só "golpe" é aceito, porque é o único veredito que a notificação manda. Um "Parece seguro"
  // vindo por link seria o próprio app da família dizendo "pode fazer o Pix".
  it.each([
    ['parece seguro', PARECE_SEGURO],
    ['sem certeza', SEM_CERTEZA],
  ])('link com "%s" não mostra nada e volta para /inicio', async (_nome, resultado) => {
    comResultado(resultado);
    await render(<Veredito />);
    expect(router.replace).toHaveBeenCalledWith('/inicio');
    expect(screen.queryByText('Parece seguro')).toBeNull();
    expect(screen.queryByText('Não deu para ter certeza')).toBeNull();
  });

  it('"Ligar para o Pedro" abre o discador com o contato de ajuda', async () => {
    comResultado(GOLPE);
    await render(<Veredito />);
    const botao = screen.getByRole('button', { name: 'Ligar para o Pedro' });
    expect(StyleSheet.flatten(botao.props.style).minHeight).toBeGreaterThanOrEqual(64);
    await fireEvent.press(botao);
    expect(Linking.openURL).toHaveBeenCalledWith('tel:+5511999990001');
  });

  it('textos com pelo menos 17px', async () => {
    comResultado(GOLPE);
    await render(<Veredito />);
    for (const texto of ['Pare. É golpe.', GOLPE.motivos[0], GOLPE.frase, 'Voltar ao início']) {
      expect(StyleSheet.flatten(screen.getByText(texto).props.style).fontSize).toBeGreaterThanOrEqual(17);
    }
  });

  it('sem parâmetro volta para /inicio', async () => {
    mock(useLocalSearchParams).mockReturnValue({});
    await render(<Veredito />);
    expect(router.replace).toHaveBeenCalledWith('/inicio');
  });

  it('parâmetro inválido volta para /inicio', async () => {
    mock(useLocalSearchParams).mockReturnValue({ r: '{x' });
    await render(<Veredito />);
    expect(router.replace).toHaveBeenCalledWith('/inicio');
  });

  it('parâmetro que não é um veredito volta para /inicio', async () => {
    comResultado({ veredito: 'talvez' });
    await render(<Veredito />);
    expect(router.replace).toHaveBeenCalledWith('/inicio');
  });
});
