import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking, StyleSheet } from 'react-native';

import * as nativo from '../modules/protecao-android';
import { AreaLiberar, QuadroBloqueio } from '../src/QuadroBloqueio';
import { senior } from '../src/temaSenior';

jest.mock('../modules/protecao-android', () => ({ liberar: jest.fn() }));

const mock = (f: unknown) => f as jest.Mock;
const ESTADO = {
  bloqueado: true,
  motivo: 'Número novo pedindo dinheiro',
  frase: 'Não faça o Pix. Ligue para o seu filho no número de sempre e pergunte se foi ele.',
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
});

async function digitarCodigo(codigo: string) {
  await fireEvent.press(screen.getByRole('button', { name: 'Responsável: liberar' }));
  await fireEvent.changeText(screen.getByLabelText('Código de 4 números'), codigo);
  await fireEvent.press(screen.getByRole('button', { name: 'Liberar' }));
}

describe('quadro de bloqueio e área de liberar', () => {
  it('mostra o título, o motivo, a frase e os 4 contatos de emergência', async () => {
    await render(<QuadroBloqueio estado={ESTADO} />);
    expect(screen.getByText('WhatsApp, Facebook e SMS estão pausados.')).toBeTruthy();
    expect(screen.getByText(ESTADO.motivo)).toBeTruthy();
    expect(screen.getByText(ESTADO.frase)).toBeTruthy();
    const contatos: [string, string][] = [
      ['Ligar para o Pedro', 'tel:+5511999990001'],
      ['Polícia · 190', 'tel:190'],
      ['SAMU · 192', 'tel:192'],
      ['Bombeiros · 193', 'tel:193'],
    ];
    for (const [nome, url] of contatos) {
      const botao = screen.getByRole('button', { name: nome });
      expect(StyleSheet.flatten(botao.props.style).minHeight).toBeGreaterThanOrEqual(64);
      await fireEvent.press(botao);
      expect(Linking.openURL).toHaveBeenLastCalledWith(url);
    }
  });

  it('código certo chama aoLiberar', async () => {
    mock(nativo.liberar).mockReturnValue('liberado');
    const aoLiberar = jest.fn();
    await render(<AreaLiberar aoLiberar={aoLiberar} />);
    await digitarCodigo('1234');
    expect(nativo.liberar).toHaveBeenCalledWith('1234');
    expect(aoLiberar).toHaveBeenCalled();
  });

  it('código errado avisa e continua bloqueado', async () => {
    mock(nativo.liberar).mockReturnValue('codigo_errado');
    const aoLiberar = jest.fn();
    await render(<AreaLiberar aoLiberar={aoLiberar} />);
    await digitarCodigo('0000');
    expect(screen.getByText('Código errado. Peça o código ao responsável.')).toBeTruthy();
    expect(aoLiberar).not.toHaveBeenCalled();
  });

  it('travado mostra a espera', async () => {
    mock(nativo.liberar).mockReturnValue('travado');
    await render(<AreaLiberar aoLiberar={jest.fn()} />);
    await digitarCodigo('0000');
    expect(screen.getByText(/5 minutos/)).toBeTruthy();
  });
});

// O quadro segue a paleta do Launcher Sênior (cartão branco com borda de emergência, "Ligar" verde),
// como os outros cartões da tela inicial.
describe('cores do quadro', () => {
  it('cartão branco com borda vermelha de emergência e "Ligar" no verde da função', async () => {
    await render(<QuadroBloqueio estado={ESTADO} />);
    const cartao = StyleSheet.flatten(screen.getByTestId('quadro-bloqueio').props.style);
    expect(cartao.backgroundColor).toBe(senior.cor.surfaceRaised);
    expect(cartao.borderColor).toBe(senior.cor.sos);
    const ligar = StyleSheet.flatten(screen.getByRole('button', { name: 'Ligar para o Pedro' }).props.style);
    expect(ligar.backgroundColor).toBe(senior.cor.fnLigar);
    const policia = StyleSheet.flatten(screen.getByRole('button', { name: 'Polícia · 190' }).props.style);
    expect(policia.borderColor).toBe(senior.cor.ink);
    expect(policia.minHeight).toBeGreaterThanOrEqual(senior.tamanho.alvoMin);
  });

  it('título na fonte do launcher', async () => {
    await render(<QuadroBloqueio estado={ESTADO} />);
    const titulo = StyleSheet.flatten(screen.getByText('WhatsApp, Facebook e SMS estão pausados.').props.style);
    expect(titulo.fontFamily).toBe(senior.texto.label.fontFamily);
    expect(titulo.color).toBe(senior.cor.ink);
  });
});

// Toque em "Liberar" sem os 4 dígitos contava como erro e podia travar o código por 5 min,
// inclusive para o responsável (code review, 30/11).
describe('código incompleto', () => {
  it.each(['', '12', '123'])('"Liberar" fica desativado com "%s" e não gasta tentativa', async (parcial) => {
    await render(<AreaLiberar aoLiberar={jest.fn()} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Responsável: liberar' }));
    await fireEvent.changeText(screen.getByLabelText('Código de 4 números'), parcial);
    const botao = screen.getByRole('button', { name: 'Liberar' });
    expect(botao.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    await fireEvent.press(botao);
    expect(nativo.liberar).not.toHaveBeenCalled();
  });

  it('com 4 dígitos, "Liberar" confere', async () => {
    mock(nativo.liberar).mockReturnValue('codigo_errado');
    await render(<AreaLiberar aoLiberar={jest.fn()} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Responsável: liberar' }));
    await fireEvent.changeText(screen.getByLabelText('Código de 4 números'), '4321');
    expect(screen.getByRole('button', { name: 'Liberar' }).props.accessibilityState).toEqual(
      expect.objectContaining({ disabled: false }),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Liberar' }));
    expect(nativo.liberar).toHaveBeenCalledWith('4321');
  });
});
