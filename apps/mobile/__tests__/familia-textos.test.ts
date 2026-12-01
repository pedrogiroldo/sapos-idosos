import type { Acompanhado, Evento } from '@sapos/contratos';

import {
  agruparPorDia,
  dataPorExtenso,
  descreverEventos,
  estadoPainel,
  golpesHojeTexto,
  itensProtecao,
  pendencias,
  tempoDesde,
} from '../src/familia/textos';

const agora = new Date('2026-11-30T12:00:00Z');
const antes = (min: number) => new Date(agora.getTime() - min * 60_000).toISOString();
const tudoLigado = { telaInicial: true, triagem: true, avisar: true, encerrar: true };
const acompanhado = (mudanca: Partial<Acompanhado>): Acompanhado => ({
  idosoId: 'i1',
  apelido: 'Mãe',
  vistoEm: antes(5),
  estado: tudoLigado,
  regraAtual: 'avisar',
  golpesHoje: 0,
  ...mudanca,
});

describe('tempoDesde', () => {
  it.each([
    [null, 'Ainda não deu sinal'],
    [antes(0.5), 'Visto agora há pouco'],
    [antes(5), 'Visto há 5 min'],
    [antes(180), 'Visto há 3 h'],
    [antes(60 * 24), 'Visto há 1 dia'],
    [antes(60 * 24 * 2 + 30), 'Visto há 2 dias'],
  ])('%s → %s', (iso, esperado) => {
    expect(tempoDesde(iso, agora)).toBe(esperado);
  });
});

describe('estadoPainel', () => {
  it('leitura do WhatsApp desligada → aviso de golpe desligado', () => {
    expect(estadoPainel(acompanhado({ estado: { ...tudoLigado, leitorWhatsapp: false, responsavel: true } }), agora)).toBe(
      'aviso_desligado',
    );
  });
  it('só sem o código do responsável → continua protegida (o app ainda avisa)', () => {
    expect(estadoPainel(acompanhado({ estado: { ...tudoLigado, leitorWhatsapp: true, responsavel: false } }), agora)).toBe(
      'protegida',
    );
  });
  it('nunca visto vem primeiro', () => {
    expect(estadoPainel(acompanhado({ vistoEm: null, estado: null }), agora)).toBe('nunca_visto');
  });
  it('visto há mais de 2 h é sem sinal, mesmo com triagem desligada', () => {
    expect(
      estadoPainel(acompanhado({ vistoEm: antes(180), estado: { ...tudoLigado, triagem: false } }), agora),
    ).toBe('sem_sinal');
  });
  it('avisos desligados', () => {
    expect(estadoPainel(acompanhado({ estado: { ...tudoLigado, avisar: false } }), agora)).toBe('aviso_desligado');
  });
  it('tudo ligado e visto há pouco é protegida', () => {
    expect(estadoPainel(acompanhado({}), agora)).toBe('protegida');
  });
  it('desligar golpista sozinho não tira a proteção', () => {
    expect(estadoPainel(acompanhado({ estado: { ...tudoLigado, encerrar: false } }), agora)).toBe('protegida');
  });
});

describe('pendencias', () => {
  it('lista só o que está desligado', () => {
    expect(pendencias({ ...tudoLigado, encerrar: false })).toEqual([
      { chave: 'encerrar', texto: 'Desligar golpista com um toque' },
    ]);
  });
});

// Conta ligações avisadas e barradas: com a regra "Avisar", nada foi barrado.
describe('golpesHojeTexto', () => {
  it.each([
    [0, null],
    [1, '1 tentativa de golpe hoje'],
    [3, '3 tentativas de golpe hoje'],
  ])('%s', (n, esperado) => {
    expect(golpesHojeTexto(n)).toBe(esperado);
  });
});

describe('itensProtecao', () => {
  it('celular com a leitura de mensagens: os dois passos entram na ordem do celular da pessoa', () => {
    const itens = itensProtecao({ ...tudoLigado, leitorWhatsapp: false, responsavel: true });
    expect(itens.map((i) => i.texto)).toEqual([
      'Tela inicial simples',
      'Aviso de golpe nas ligações',
      'Aviso na tela quando o telefone toca',
      'Aviso de golpe no WhatsApp',
      'Código para liberar o WhatsApp',
      'Desligar golpista com um toque',
    ]);
    expect(pendencias({ ...tudoLigado, leitorWhatsapp: false, responsavel: true })).toEqual([
      { chave: 'leitorWhatsapp', texto: 'Aviso de golpe no WhatsApp' },
    ]);
  });
  it('celular sem a leitura de mensagens (versão antiga): só os quatro passos', () => {
    expect(itensProtecao(tudoLigado)).toHaveLength(4);
  });
});

describe('descreverEventos', () => {
  // Sem notificação para o idoso, "mensagem_avisada" é o golpe que NÃO pausou os apps (carência
  // depois de liberar ou celular sem código): o texto não pode dizer que alguém foi avisado.
  it('mensagem de golpe com apps pausados e golpe que não pausou', () => {
    const base = { ocorridoEm: '2026-11-30T12:00:00.000Z', dados: { tipoGolpe: 'falso_parente' as const } };
    const itens = descreverEventos([
      { ...base, id: 'm1', tipo: 'mensagem_bloqueada' },
      { ...base, id: 'm2', tipo: 'mensagem_avisada' },
    ]);
    expect(itens.map((i) => [i.titulo, i.icone, i.tom])).toEqual([
      ['Mensagem de golpe pausou o WhatsApp', 'mensagem', 'atencao'],
      ['Mensagem de golpe sem bloqueio', 'mensagem', 'atencao'],
    ]);
    expect(itens[0].detalhe).toContain('WhatsApp, Facebook e SMS pausados até liberar');
    expect(itens[1].detalhe).toContain('o celular não pausou os apps');
    expect(itens[1].titulo).not.toMatch(/avisad/);
  });
  const avisada: Evento = {
    id: 'e1',
    tipo: 'ligacao_avisada',
    ocorridoEm: '2026-11-30T13:12:00.000Z',
    dados: { tipoGolpe: 'falso_banco' },
  };

  it('junta a resposta ao alerta na ligação avisada', () => {
    const resposta: Evento = {
      id: 'e1:resposta',
      tipo: 'alerta_respondido',
      ocorridoEm: '2026-11-30T13:12:20.000Z',
      dados: { eventoId: 'e1', resposta: 'nao_atender' },
    };
    const itens = descreverEventos([resposta, avisada]);
    expect(itens).toHaveLength(1);
    expect(itens[0]).toMatchObject({
      id: 'e1',
      titulo: 'Ligação de golpe avisada',
      detalhe: 'Finge ser do banco · não atendeu',
      hora: '10:12',
      tom: 'atencao',
      icone: 'ligacao',
    });
  });

  it('descreve cada tipo de evento', () => {
    const lista: Evento[] = [
      { id: 'b', tipo: 'ligacao_bloqueada', ocorridoEm: avisada.ocorridoEm, dados: { tipoGolpe: 'falso_inss' } },
      { id: 'm1', tipo: 'mensagem_conferida', ocorridoEm: avisada.ocorridoEm, dados: { veredito: 'golpe', tipoGolpe: 'pix_urgente' } },
      { id: 'm2', tipo: 'mensagem_conferida', ocorridoEm: avisada.ocorridoEm, dados: { veredito: 'parece_seguro' } },
      { id: 'm3', tipo: 'mensagem_conferida', ocorridoEm: avisada.ocorridoEm, dados: { veredito: 'sem_certeza' } },
      { id: 'p', tipo: 'pedido_ajuda', ocorridoEm: avisada.ocorridoEm, dados: { contatoId: 'c1' } },
    ];
    expect(descreverEventos(lista).map((i) => [i.titulo, i.detalhe, i.tom])).toEqual([
      ['Ligação de golpe barrada', 'Finge ser do INSS · nem tocou', 'atencao'],
      ['Mensagem de golpe', 'Pede Pix com pressa', 'atencao'],
      ['Mensagem conferida', 'Parece seguro', 'protegido'],
      ['Mensagem conferida', 'Não deu para ter certeza', 'neutro'],
      ['Pediu ajuda', 'Ligou para um contato de ajuda', 'ajuda'],
    ]);
  });
});

describe('agruparPorDia', () => {
  it('usa o dia de São Paulo, não o de UTC', () => {
    const itens = [
      { id: 'a', ocorridoEm: '2026-11-30T03:30:00Z' },
      { id: 'b', ocorridoEm: '2026-11-30T02:30:00Z' },
      { id: 'c', ocorridoEm: '2026-11-27T15:00:00Z' },
    ];
    const grupos = agruparPorDia(itens, agora);
    expect(grupos.map((g) => [g.dia, g.itens.map((i) => i.id)])).toEqual([
      ['Hoje', ['a']],
      ['Ontem', ['b']],
      ['Sexta, 27 de novembro', ['c']],
    ]);
  });
});

describe('dataPorExtenso', () => {
  it('escreve o dia da semana sem "-feira"', () => {
    expect(dataPorExtenso(new Date('2026-11-29T15:00:00Z'))).toBe('Domingo, 29 de novembro');
    expect(dataPorExtenso(new Date('2026-11-27T15:00:00Z'))).toBe('Sexta, 27 de novembro');
  });
});
