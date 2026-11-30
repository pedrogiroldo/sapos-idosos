import { fireEvent, render, screen } from '@testing-library/react-native';
import type { DetalheAcompanhado } from '@sapos/contratos';
import { router } from 'expo-router';
import { BackHandler } from 'react-native';

import Detalhe from '../app/familia/[idosoId]/index';
import Atividade from '../app/familia/[idosoId]/atividade';
import { ErroApi, SemInternet } from '../src/api/cliente';
import { detalhe, eventos, trocarCodigoDestravar } from '../src/familia/api';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true), replace: jest.fn() },
  useLocalSearchParams: () => ({ idosoId: 'idoso-1' }),
}));
jest.mock('../src/api/cliente', () => require('./familia-mocks').mockCliente());
jest.mock('../src/familia/api', () => ({ detalhe: jest.fn(), eventos: jest.fn(), trocarCodigoDestravar: jest.fn() }));

const m = (f: unknown) => f as jest.Mock;
const agora = new Date('2026-11-29T13:30:00Z');
const avisada = {
  id: 'e1',
  tipo: 'ligacao_avisada' as const,
  ocorridoEm: '2026-11-29T13:12:00.000Z',
  dados: { tipoGolpe: 'falso_banco' as const },
};
const dados: DetalheAcompanhado = {
  idosoId: 'idoso-1',
  apelido: 'Mãe',
  vistoEm: '2026-11-29T13:25:00.000Z',
  estado: { telaInicial: true, triagem: true, avisar: true, encerrar: false },
  regraAtual: 'avisar',
  golpesHoje: 1,
  versaoBase: 0,
  eventosHoje: [avisada],
  codigoDestravar: '0427',
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: agora, advanceTimers: true });
  m(detalhe).mockResolvedValue(dados);
});
afterEach(() => jest.useRealTimers());

describe('celular da pessoa acompanhada', () => {
  it('voltar do Android sem tela anterior (logo depois de parear) leva ao painel, não fecha o app', async () => {
    m(router.canGoBack).mockReturnValue(false);
    const assinar = jest.spyOn(BackHandler, 'addEventListener');
    await render(<Detalhe />);
    await screen.findByText('Mãe');
    const aoVoltar = assinar.mock.calls.at(-1)?.[1] as () => boolean;
    expect(aoVoltar()).toBe(true);
    expect(router.replace).toHaveBeenCalledWith('/familia');
    m(router.canGoBack).mockReturnValue(true);
  });

  it('voltar do Android com tela anterior deixa o Android voltar normalmente', async () => {
    const assinar = jest.spyOn(BackHandler, 'addEventListener');
    await render(<Detalhe />);
    await screen.findByText('Mãe');
    const aoVoltar = assinar.mock.calls.at(-1)?.[1] as () => boolean;
    expect(aoVoltar()).toBe(false);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('pessoa que deixou de ser acompanhada: avisa e leva ao painel, sem "Tentar de novo"', async () => {
    m(detalhe).mockRejectedValue(new ErroApi(404, 'Pessoa não encontrada.'));
    await render(<Detalhe />);
    expect(await screen.findByText('Você não acompanha mais essa pessoa.')).toBeTruthy();
    expect(screen.queryByText('Tentar de novo')).toBeNull();
    await fireEvent.press(screen.getByText('Ver quem você acompanha'));
    expect(router.replace).toHaveBeenCalledWith('/familia');
  });

  it('pessoa que deixou de ser acompanhada com a tela já aberta: o aviso aparece por cima dos dados antigos', async () => {
    await render(<Detalhe />);
    await screen.findByText('Mãe');
    m(detalhe).mockRejectedValue(new ErroApi(404, 'Pessoa não encontrada.'));
    await jest.advanceTimersByTimeAsync(30_000);
    expect(await screen.findByText('Você não acompanha mais essa pessoa.')).toBeTruthy();
  });
  it('erro ao carregar o detalhe mostra o aviso e tenta de novo', async () => {
    m(detalhe).mockRejectedValueOnce(new ErroApi(500, 'x')).mockResolvedValue(dados);
    await render(<Detalhe />);
    expect(await screen.findByText('Não deu para carregar agora.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Tentar de novo'));
    expect(await screen.findByText('Desligar golpista com um toque')).toBeTruthy();
  });

  it('erro ao carregar a atividade mostra o aviso', async () => {
    m(eventos).mockRejectedValue(new ErroApi(500, 'x'));
    await render(<Atividade />);
    expect(await screen.findByText('Não deu para carregar agora.')).toBeTruthy();
  });

  it('mostra o apelido, a pendência e nenhuma bateria', async () => {
    await render(<Detalhe />);
    expect(await screen.findByText('Mãe')).toBeTruthy();
    expect(screen.getByText('Desligar golpista com um toque')).toBeTruthy();
    expect(screen.getByText(/leva direto ao pedido/)).toBeTruthy();
    expect(screen.queryByText(/bateria/i)).toBeNull();
  });

  it('mostra o que aconteceu hoje e "Ver tudo" abre a lista', async () => {
    await render(<Detalhe />);
    expect(await screen.findByText('Ligação de golpe avisada')).toBeTruthy();
    await fireEvent.press(screen.getByText('Ver tudo'));
    expect(router.push).toHaveBeenCalledWith('/familia/idoso-1/atividade');
  });

  it('os ajustes vêm em destaque, com uma frase do que fazem, antes de "Hoje"', async () => {
    await render(<Detalhe />);
    expect(await screen.findByText('Avisar ou barrar ligações de golpe')).toBeTruthy();
    expect(screen.getByText('Quais botões aparecem para a pessoa')).toBeTruthy();
    expect(screen.getByText('Quem aparece para ligar e pedir ajuda')).toBeTruthy();
    const textos: string[] = [];
    const juntar = (no: unknown): void => {
      if (typeof no === 'string') textos.push(no);
      else if (Array.isArray(no)) no.forEach(juntar);
      else if (no && typeof no === 'object' && 'children' in no) juntar((no as { children: unknown }).children);
    };
    juntar(screen.toJSON());
    expect(textos.indexOf('Ajustar o celular')).toBeGreaterThan(-1);
    expect(textos.indexOf('Ajustar o celular')).toBeLessThan(textos.indexOf('Hoje'));
  });

  it('"Funções da tela inicial" e "Contatos" abrem os ajustes', async () => {
    await render(<Detalhe />);
    await fireEvent.press(await screen.findByText('Funções da tela inicial'));
    expect(router.push).toHaveBeenCalledWith('/familia/idoso-1/funcoes');
    await fireEvent.press(screen.getByText('Contatos'));
    expect(router.push).toHaveBeenCalledWith('/familia/idoso-1/contatos');
  });

  it('"Ligações suspeitas" abre o ajuste', async () => {
    await render(<Detalhe />);
    await fireEvent.press(await screen.findByText('Ligações suspeitas'));
    expect(router.push).toHaveBeenCalledWith('/familia/idoso-1/ligacoes');
  });
});

describe('o que aconteceu', () => {
  it('agrupa por dia e não mostra o conteúdo', async () => {
    m(eventos).mockResolvedValue([
      avisada,
      { id: 'b1', tipo: 'ligacao_bloqueada', ocorridoEm: '2026-11-28T17:30:00.000Z', dados: { tipoGolpe: 'falso_inss' } },
    ]);
    await render(<Atividade />);
    expect(await screen.findByText('Hoje')).toBeTruthy();
    expect(screen.getByText('Ontem')).toBeTruthy();
    expect(screen.getByText('Finge ser do INSS · nem tocou')).toBeTruthy();
    expect(screen.getByText(/O que foi dito ou escrito fica só com a pessoa/)).toBeTruthy();
  });

  it('carrega os mais antigos a partir do último', async () => {
    m(eventos)
      .mockResolvedValueOnce(Array.from({ length: 50 }, (_, i) => ({ ...avisada, id: `e${i}` })))
      .mockResolvedValueOnce([]);
    await render(<Atividade />);
    await fireEvent.press(await screen.findByText('Ver mais antigos'));
    expect(eventos).toHaveBeenLastCalledWith('idoso-1', avisada.ocorridoEm);
  });
});

describe('código para destravar o celular', () => {
  it('mostra o código em dígitos separados e a instrução', async () => {
    await render(<Detalhe />);
    expect(await screen.findByText('Código para destravar o celular')).toBeTruthy();
    expect(screen.getByLabelText('Código 0 4 2 7')).toBeTruthy();
    expect(screen.getByText('0 4 2 7')).toBeTruthy();
    expect(screen.getByText('Digite no celular dela, segurando o relógio por 1 segundo.')).toBeTruthy();
  });

  it('pede confirmação e, ao trocar, mostra o código novo', async () => {
    m(trocarCodigoDestravar).mockResolvedValue({ codigoDestravar: '9081' });
    await render(<Detalhe />);
    await fireEvent.press(await screen.findByText('Trocar código'));
    expect(trocarCodigoDestravar).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Trocar'));
    expect(trocarCodigoDestravar).toHaveBeenCalledWith('idoso-1');
    expect(await screen.findByLabelText('Código 9 0 8 1')).toBeTruthy();
    expect(screen.getByText('O celular dela passa a usar o código novo quando tiver internet.')).toBeTruthy();
  });

  it('sem trocar, não mostra o aviso do código novo', async () => {
    await render(<Detalhe />);
    await screen.findByText('Código para destravar o celular');
    expect(screen.queryByText('O celular dela passa a usar o código novo quando tiver internet.')).toBeNull();
  });

  it('se o código mudar no servidor (outra pessoa trocou), mostra o do servidor', async () => {
    m(trocarCodigoDestravar).mockResolvedValue({ codigoDestravar: '9081' });
    await render(<Detalhe />);
    await fireEvent.press(await screen.findByText('Trocar código'));
    await fireEvent.press(screen.getByText('Trocar'));
    await screen.findByLabelText('Código 9 0 8 1');
    m(detalhe).mockResolvedValue({ ...dados, codigoDestravar: '5555' });
    await jest.advanceTimersByTimeAsync(30_000);
    expect(await screen.findByLabelText('Código 5 5 5 5')).toBeTruthy();
  });

  it('cancelar não troca o código', async () => {
    await render(<Detalhe />);
    await fireEvent.press(await screen.findByText('Trocar código'));
    await fireEvent.press(screen.getByText('Cancelar'));
    expect(trocarCodigoDestravar).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Código 0 4 2 7')).toBeTruthy();
    expect(screen.queryByText('Trocar')).toBeNull();
  });

  it('sem código (celular ainda não sincronizou), o cartão não aparece', async () => {
    m(detalhe).mockResolvedValue({ ...dados, codigoDestravar: null });
    await render(<Detalhe />);
    await screen.findByText('Mãe');
    expect(screen.queryByText('Código para destravar o celular')).toBeNull();
  });

  it('avisa quando a troca falha e mantém o código', async () => {
    m(trocarCodigoDestravar).mockRejectedValue(new SemInternet());
    await render(<Detalhe />);
    await fireEvent.press(await screen.findByText('Trocar código'));
    await fireEvent.press(screen.getByText('Trocar'));
    expect(await screen.findByText('Sem internet agora. Ligue a internet para continuar.')).toBeTruthy();
    expect(screen.getByLabelText('Código 0 4 2 7')).toBeTruthy();
  });
});
