import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ConfigIdoso, Contato, DetalheAcompanhado } from '@sapos/contratos';

import Contatos from '../app/familia/[idosoId]/contatos';
import { detalhe, gravarConfig, lerConfig } from '../src/familia/api';
import { cores } from '../src/temaFamilia';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), canGoBack: jest.fn(() => true), replace: jest.fn() },
  useLocalSearchParams: () => ({ idosoId: 'idoso-1' }),
}));
jest.mock('../src/api/cliente', () => require('./familia-mocks').mockCliente());
jest.mock('../src/familia/api', () => ({ detalhe: jest.fn(), lerConfig: jest.fn(), gravarConfig: jest.fn() }));

const m = (f: unknown) => f as jest.Mock;
const contato = (id: string, nome: string, ajuda = false): Contato => ({
  id,
  nome,
  parentesco: 'Filha',
  telefone: `+55119000001${id.padStart(2, '0')}`,
  cor: 'mensagens',
  ajuda,
});
const ana = contato('1', 'Ana');
const bia = contato('2', 'Bia');
const base: ConfigIdoso = {
  versao: 3,
  regraLigacoes: 'avisar',
  numerosExtras: [],
  funcoes: ['ligar'],
  contatos: [ana, bia],
};
const pessoa = { idosoId: 'idoso-1', apelido: 'Mãe' } as DetalheAcompanhado;
const comContatos = (contatos: Contato[]) => m(lerConfig).mockResolvedValue({ ...base, contatos });
const contatosGravados = () => m(gravarConfig).mock.calls[0][1].contatos as Contato[];

async function preencher(nome: string, parentesco: string, telefone: string) {
  await fireEvent.press(await screen.findByText('Adicionar contato'));
  await fireEvent.changeText(screen.getByLabelText('Nome'), nome);
  await fireEvent.changeText(screen.getByLabelText('Parentesco'), parentesco);
  await fireEvent.changeText(screen.getByLabelText('Telefone'), telefone);
}

beforeEach(() => {
  jest.clearAllMocks();
  comContatos(base.contatos);
  m(detalhe).mockResolvedValue(pessoa);
  m(gravarConfig).mockImplementation(async (_id, c) => ({ ...c, versao: 4 }));
});

describe('contatos da tela inicial', () => {
  it('lista com parentesco e telefone formatado, e conta quantos de 5', async () => {
    await render(<Contatos />);
    expect(await screen.findByText('Ana')).toBeTruthy();
    expect(screen.getByText('Filha · (11) 90000-0101')).toBeTruthy();
    expect(screen.getByText('2 de 5')).toBeTruthy();
  });

  it('adiciona um contato com a cor escolhida e manda para o celular', async () => {
    await render(<Contatos />);
    await preencher('Carlos', 'Neto', '(11) 90000-0103');
    await fireEvent.press(screen.getByLabelText('Cor roxa'));
    await fireEvent.press(screen.getByText('Salvar contato'));
    expect(screen.getByText('Neto · (11) 90000-0103')).toBeTruthy();
    await fireEvent.press(screen.getByText('Mandar para o celular'));
    expect(contatosGravados()).toEqual([
      ana,
      bia,
      { id: expect.any(String), nome: 'Carlos', parentesco: 'Neto', telefone: '+5511900000103', cor: 'fotos', ajuda: false },
    ]);
  });

  it('o 5º contato esconde "Adicionar contato"', async () => {
    comContatos([ana, bia, contato('3', 'Caio'), contato('4', 'Dani')]);
    await render(<Contatos />);
    await preencher('Edu', 'Neto', '11900000105');
    await fireEvent.press(screen.getByText('Salvar contato'));
    expect(screen.getByText('5 de 5')).toBeTruthy();
    expect(screen.queryByText('Adicionar contato')).toBeNull();
  });

  it('cada campo tem rótulo visível e exemplo legível (o placeholder sozinho some no HyperOS)', async () => {
    await render(<Contatos />);
    await fireEvent.press(await screen.findByText('Adicionar contato'));
    expect(screen.getByText('Nome')).toBeTruthy();
    expect(screen.getByText('Parentesco (opcional)')).toBeTruthy();
    expect(screen.getByText('Telefone com DDD')).toBeTruthy();
    expect(screen.getByText('Cor do botão na tela da pessoa')).toBeTruthy();
    for (const rotulo of ['Nome', 'Parentesco', 'Telefone']) {
      expect(screen.getByLabelText(rotulo).props.placeholderTextColor).toBe(cores.inkMuted);
    }
  });

  it('telefone "123" avisa e não salva', async () => {
    await render(<Contatos />);
    await preencher('Carlos', 'Neto', '123');
    await fireEvent.press(screen.getByText('Salvar contato'));
    expect(screen.getByText('Telefone inválido. Use DDD + número.')).toBeTruthy();
    expect(screen.getByText('2 de 5')).toBeTruthy();
  });

  it('sem nome, avisa e não salva', async () => {
    await render(<Contatos />);
    await preencher('   ', 'Neto', '11900000103');
    await fireEvent.press(screen.getByText('Salvar contato'));
    expect(screen.getByText('Escreva o nome.')).toBeTruthy();
    expect(screen.getByText('2 de 5')).toBeTruthy();
  });

  it('tocar "Ajuda" em Ana liga só nela', async () => {
    await render(<Contatos />);
    await fireEvent.press(await screen.findByLabelText('Recebe pedido de ajuda: Ana'));
    await fireEvent.press(screen.getByText('Mandar para o celular'));
    expect(contatosGravados()).toEqual([{ ...ana, ajuda: true }, bia]);
  });

  it('"Tirar" remove o contato', async () => {
    await render(<Contatos />);
    await fireEvent.press(await screen.findByLabelText('Tirar Bia'));
    await fireEvent.press(screen.getByText('Mandar para o celular'));
    expect(contatosGravados()).toEqual([ana]);
  });
});
