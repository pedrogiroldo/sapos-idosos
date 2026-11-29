import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ConfigIdoso, DetalheAcompanhado } from '@sapos/contratos';
import { StyleSheet } from 'react-native';

import Funcoes from '../app/familia/[idosoId]/funcoes';
import { detalhe, gravarConfig, lerConfig } from '../src/familia/api';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), canGoBack: jest.fn(() => true), replace: jest.fn() },
  useLocalSearchParams: () => ({ idosoId: 'idoso-1' }),
}));
jest.mock('../src/api/cliente', () => require('./familia-mocks').mockCliente());
jest.mock('../src/familia/api', () => ({ detalhe: jest.fn(), lerConfig: jest.fn(), gravarConfig: jest.fn() }));

const m = (f: unknown) => f as jest.Mock;
const base: ConfigIdoso = {
  versao: 3,
  regraLigacoes: 'avisar',
  numerosExtras: [],
  funcoes: ['ligar', 'mensagens', 'video', 'fotos', 'camera'],
  contatos: [],
};
const pessoa = { idosoId: 'idoso-1', apelido: 'Mãe' } as DetalheAcompanhado;

function comFuncoes(funcoes: ConfigIdoso['funcoes']) {
  m(lerConfig).mockResolvedValue({ ...base, funcoes });
}

beforeEach(() => {
  jest.clearAllMocks();
  comFuncoes(base.funcoes);
  m(detalhe).mockResolvedValue(pessoa);
  m(gravarConfig).mockImplementation(async (_id, c) => ({ ...c, versao: 4 }));
});

describe('funções da tela inicial', () => {
  it('desligar "Vídeo" e mandar grava as outras, na ordem fixa', async () => {
    await render(<Funcoes />);
    await fireEvent.press(await screen.findByLabelText('Vídeo'));
    await fireEvent.press(screen.getByText('Mandar para o celular'));
    const { versao: _v, ...resto } = base;
    expect(gravarConfig).toHaveBeenCalledWith('idoso-1', {
      ...resto,
      funcoes: ['ligar', 'mensagens', 'fotos', 'camera'],
    });
  });

  it('ligar uma função a põe no lugar dela, não no fim', async () => {
    comFuncoes(['camera', 'ligar']);
    await render(<Funcoes />);
    await fireEvent.press(await screen.findByLabelText('Fotos'));
    await fireEvent.press(screen.getByText('Mandar para o celular'));
    expect(m(gravarConfig).mock.calls[0][1].funcoes).toEqual(['ligar', 'fotos', 'camera']);
  });

  it('o interruptor diz se está ligado', async () => {
    comFuncoes(['ligar']);
    await render(<Funcoes />);
    expect((await screen.findByLabelText('Ligar')).props.accessibilityState).toEqual({ checked: true });
    expect(screen.getByLabelText('Vídeo').props.accessibilityState).toEqual({ checked: false });
  });

  it('prévia em duas colunas: com 3 funções, a terceira ocupa a linha toda', async () => {
    comFuncoes(['ligar', 'fotos', 'camera']);
    await render(<Funcoes />);
    const largura = (id: string) => StyleSheet.flatten(screen.getByTestId(`previa-${id}`).props.style).width;
    await screen.findByTestId('previa-ligar');
    expect(largura('ligar')).not.toBe('100%');
    expect(largura('fotos')).not.toBe('100%');
    expect(largura('camera')).toBe('100%');
    expect(screen.queryByTestId('previa-video')).toBeNull();
  });

  it('"Isso é golpe?" fica sempre e não tem interruptor', async () => {
    await render(<Funcoes />);
    expect(await screen.findByText('“Isso é golpe?” fica sempre')).toBeTruthy();
    expect(screen.queryByLabelText('Isso é golpe?')).toBeNull();
  });

  it('sem mudança, não deixa mandar', async () => {
    await render(<Funcoes />);
    await screen.findByLabelText('Vídeo');
    await fireEvent.press(screen.getByText('Mandar para o celular'));
    expect(gravarConfig).not.toHaveBeenCalled();
  });
});
