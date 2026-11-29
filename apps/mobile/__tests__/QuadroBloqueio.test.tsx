import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking, StyleSheet } from 'react-native';

import * as nativo from '../modules/protecao-android';
import { AreaLiberar, QuadroBloqueio } from '../src/QuadroBloqueio';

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
  await fireEvent.changeText(screen.getByLabelText('Código de 6 números'), codigo);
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
    await digitarCodigo('123456');
    expect(nativo.liberar).toHaveBeenCalledWith('123456');
    expect(aoLiberar).toHaveBeenCalled();
  });

  it('código errado avisa e continua bloqueado', async () => {
    mock(nativo.liberar).mockReturnValue('codigo_errado');
    const aoLiberar = jest.fn();
    await render(<AreaLiberar aoLiberar={aoLiberar} />);
    await digitarCodigo('000000');
    expect(screen.getByText('Código errado. Peça um código novo ao responsável.')).toBeTruthy();
    expect(aoLiberar).not.toHaveBeenCalled();
  });

  it('travado mostra a espera', async () => {
    mock(nativo.liberar).mockReturnValue('travado');
    await render(<AreaLiberar aoLiberar={jest.fn()} />);
    await digitarCodigo('000000');
    expect(screen.getByText(/5 minutos/)).toBeTruthy();
  });
});
