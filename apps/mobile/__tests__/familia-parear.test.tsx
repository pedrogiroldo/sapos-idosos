import { fireEvent, render, screen } from '@testing-library/react-native';
import { BackHandler } from 'react-native';
import { router } from 'expo-router';

import ParearResponsavel from '../app/familia/parear';
import { ErroApi } from '../src/api/cliente';
import { aceitarPareamento } from '../src/familia/api';

let mockParams: Record<string, string> = {};
const mockRecomecar = jest.fn();
jest.mock('../src/recomecar', () => ({ useRecomecar: () => mockRecomecar }));
jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('../src/api/cliente', () => require('./familia-mocks').mockCliente());
jest.mock('../src/familia/api', () => ({ aceitarPareamento: jest.fn() }));

const m = (f: unknown) => f as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
});

async function preencher(codigo: string, apelido: string) {
  await fireEvent.changeText(screen.getByLabelText('Código que aparece no celular da pessoa'), codigo);
  await fireEvent.changeText(screen.getByLabelText('Como você chama essa pessoa?'), apelido);
}

describe('responsável digita o código', () => {
  it('na primeira vez, "Voltar" leva à escolha do modo mesmo com tela na pilha (o painel vazio mandaria de volta)', async () => {
    await render(<ParearResponsavel />);
    await fireEvent.press(screen.getByText('Voltar'));
    expect(mockRecomecar).toHaveBeenCalledWith('modo');
  });

  it('o botão voltar do Android também leva à escolha do modo', async () => {
    const assinar = jest.spyOn(BackHandler, 'addEventListener');
    await render(<ParearResponsavel />);
    const aoVoltar = assinar.mock.calls.at(-1)?.[1] as () => boolean;
    expect(aoVoltar()).toBe(true);
    expect(mockRecomecar).toHaveBeenCalledWith('modo');
  });

  it('vindo do painel ("Acompanhar outra pessoa"), "Voltar" volta ao painel', async () => {
    mockParams = { outra: '1' };
    await render(<ParearResponsavel />);
    await fireEvent.press(screen.getByText('Voltar'));
    expect(router.back).toHaveBeenCalled();
  });

  it('com 5 números o botão fica desligado', async () => {
    await render(<ParearResponsavel />);
    await preencher('48291', 'Mãe');
    await fireEvent.press(screen.getByText('Ligar os celulares'));
    expect(aceitarPareamento).not.toHaveBeenCalled();
  });

  it('só aceita números no código', async () => {
    await render(<ParearResponsavel />);
    await preencher('48-29 15', 'Mãe');
    expect(screen.getByLabelText('Código que aparece no celular da pessoa').props.value).toBe('482915');
  });

  it('mostra o erro que a API mandou', async () => {
    m(aceitarPareamento).mockRejectedValue(new ErroApi(400, 'Esse código venceu. Peça um novo no celular da pessoa.'));
    await render(<ParearResponsavel />);
    await preencher('482915', 'Mãe');
    await fireEvent.press(screen.getByText('Ligar os celulares'));
    expect(await screen.findByText('Esse código venceu. Peça um novo no celular da pessoa.')).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('pareado, abre o celular da pessoa', async () => {
    m(aceitarPareamento).mockResolvedValue({ idosoId: 'idoso-1' });
    await render(<ParearResponsavel />);
    await preencher('482915', '  Mãe ');
    await fireEvent.press(screen.getByText('Ligar os celulares'));
    expect(aceitarPareamento).toHaveBeenCalledWith('482915', 'Mãe');
    expect(router.replace).toHaveBeenCalledWith('/familia/idoso-1');
  });
});
