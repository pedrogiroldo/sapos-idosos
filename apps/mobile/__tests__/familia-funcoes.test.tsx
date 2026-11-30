import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ConfigIdoso, DetalheAcompanhado } from '@sapos/contratos';

import { router } from 'expo-router';

import Funcoes from '../app/familia/[idosoId]/funcoes';
import { ErroApi } from '../src/api/cliente';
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
  it('pessoa que deixou de ser acompanhada: avisa e leva ao painel', async () => {
    m(lerConfig).mockRejectedValue(new ErroApi(404, 'Pessoa não encontrada.'));
    await render(<Funcoes />);
    expect(await screen.findByText('Você não acompanha mais essa pessoa.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Ver quem você acompanha'));
    expect(router.replace).toHaveBeenCalledWith('/familia');
  });

  it('erro ao carregar a configuração mostra o aviso e tenta de novo', async () => {
    m(lerConfig).mockRejectedValueOnce(new ErroApi(500, 'x'));
    await render(<Funcoes />);
    expect(await screen.findByText('Não deu para carregar agora.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Tentar de novo'));
    expect(await screen.findByLabelText('Vídeo')).toBeTruthy();
  });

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

  it('só os interruptores: sem prévia nem a linha fixa do "Isso é golpe?"', async () => {
    await render(<Funcoes />);
    await screen.findByLabelText('Vídeo');
    expect(screen.queryByText('Como vai ficar no celular')).toBeNull();
    expect(screen.queryByTestId('previa-ligar')).toBeNull();
    expect(screen.queryByText(/Isso é golpe/)).toBeNull();
  });

  it('sem mudança, não deixa mandar', async () => {
    await render(<Funcoes />);
    await screen.findByLabelText('Vídeo');
    await fireEvent.press(screen.getByText('Mandar para o celular'));
    expect(gravarConfig).not.toHaveBeenCalled();
  });
});
