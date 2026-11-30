import { extrairSinais, verificarDeterministico } from '..';
import type { SinalId } from '../tipos';

// Coletânea de golpes comuns no Brasil (Febraban, Aliança Nacional de Combate a Fraudes Bancárias
// Digitais/MJ, Serasa, bancos e imprensa; pesquisa de 29/11/2026). Cada termo novo tem os dois lados:
// o golpe que precisa pegar e a frase de família parecida que não pode pegar.

const ids = (texto: string) => extrairSinais(texto).map((s) => s.id);

const sinais: [SinalId, string[], string[]][] = [
  [
    'autoridade_banco',
    [
      'FEBRABAN: assunto urgente sobre sua conta',
      'Compra aprovada de R$ 2.390,00 na loja X',
      'Compra não reconhecida no seu cartão',
      'Identificamos uma transação suspeita',
      'Ligue para a central de atendimento 0800 123 4567',
      'Aviso do Banco do Brasil',
    ],
    ['Comprei o presente da vó ontem', 'Já fiz a compra do mercado'],
  ],
  [
    'autoridade_inss',
    [
      'Você tem valores a receber do Banco Central',
      'Seu CPF está irregular',
      'CPF pendente de regularização',
      'Sua restituição do imposto de renda foi liberada',
      'DETRAN: multa em aberto no seu veículo',
      'IPVA atrasado',
      'Saque do FGTS disponível',
      'Seu precatório foi liberado, retire o alvará',
    ],
    ['Vou no médico amanhã cedo', 'O carro está na oficina'],
  ],
  [
    'entrega_taxa',
    [
      'Sua encomenda está retida, pague a taxa',
      'Correios: pacote aguardando pagamento da taxa de liberação',
      'Encomenda pendente de tributação',
      'Seu pacote foi taxado',
    ],
    ['Chegou a encomenda que você pediu', 'Os Correios entregaram o pacote hoje'],
  ],
  [
    'emprego_falso',
    [
      'Ganhe renda extra no celular',
      'Vaga de trabalho em casa, só curtir vídeos',
      'Pagamos para avaliar produtos',
      'Trabalho online com tarefas simples, ganhe até R$ 500 por dia',
    ],
    ['Hoje tenho muito trabalho', 'Vi um vídeo engraçado', 'Fiz as tarefas de casa'],
  ],
  [
    'pedido_intimo',
    ['Me manda um nude', 'manda nudes', 'quero uma foto íntima sua', 'manda foto pelada', 'foto sem roupa'],
    ['Manda uma foto do bolo', 'Que foto linda das crianças'],
  ],
  [
    'pedido_dinheiro',
    [
      'Te mandei um pix por engano',
      'Fiz um pix errado, pode devolver?',
      'Preciso que você devolva o pix',
      'Efetue o pagamento hoje',
      'Pague o valor para quitar a dívida',
      'Empréstimo aprovado na hora',
    ],
    ['Bom dia, mãe!', 'Paguei a conta de luz'],
  ],
  [
    'ameaca',
    [
      'Seu nome está irregular',
      'Você tem uma pendência',
      'Regularize sua situação',
      'Prazo final para pagamento',
      'Última notificação antes do protesto',
      'Pague sob pena de bloqueio',
      'Estamos com seu filho, ele foi sequestrado',
    ],
    ['A reunião foi marcada para amanhã', 'O ônibus atrasou'],
  ],
  [
    'premio',
    [
      'Parabéns! Seu número foi contemplado',
      'Você foi selecionado para receber',
      'Ganhe um brinde exclusivo',
      'Cashback liberado na sua conta',
    ],
    ['Parabéns pelo aniversário, vó!', 'Ganhei um brinde na loja'],
  ],
  [
    'codigo',
    [
      'Me passa o código de 6 dígitos',
      'Informe o código de ativação',
      'Desative a verificação em duas etapas',
    ],
    ['Qual o código de barras do boleto?'],
  ],
];

describe.each(sinais)('sinal %s', (id, pega, naoPega) => {
  test.each(pega)(`pega "%s"`, (texto) => {
    expect(ids(texto)).toContain(id);
  });
  if (naoPega.length) {
    test.each(naoPega)(`não pega "%s"`, (texto) => {
      expect(ids(texto)).not.toContain(id);
    });
  }
});

// Mensagens de família com palavras da coletânea: nenhuma pode virar golpe pelas regras.
test.each([
  'Parabéns pelo aniversário, vó! Te mandei um presente pelos Correios',
  'Chegou a encomenda que você pediu, mãe',
  'Paguei a multa do carro, já está tudo certo',
  'Ganhei um brinde na loja e guardei pra você',
  'Comprei o presente da vó ontem, foi caro',
  'Hoje tenho muito trabalho, depois te ligo',
  'Manda uma foto do bolo!',
])('família não vira golpe: "%s"', (texto) => {
  expect(verificarDeterministico(texto).veredito).toBe('duvida');
});

// Combinações fortes novas: golpe pelas regras, sem precisar da IA.
test.each([
  ['Correios: sua encomenda está retida. Pague a taxa em correios-entrega.net', 'Cobra taxa para liberar encomenda'],
  ['Sua encomenda está retida, faça o pix da taxa de R$ 39,90', 'Cobra taxa para liberar encomenda'],
  ['Ganhe renda extra curtindo vídeos! Acesse vagas-online.com', 'Promete dinheiro fácil'],
  ['Trabalho em casa com tarefas simples. Faça um pix de R$ 50 para liberar', 'Promete dinheiro fácil'],
  ['Oi, me manda um nude', 'Pede foto íntima'],
  ['Sua conta será bloqueada. Pague o boleto hoje', 'Ameaça e pede dinheiro'],
  ['Estamos com seu filho. Faça um pix de R$ 5.000 agora', 'Ameaça e pede dinheiro'],
  ['Parabéns, você foi contemplado! Resgate em premios-brasil.com', 'Promete prêmio e manda link'],
  // Com verbo de envio, a combinação de código (que já existia) vem antes: "Não mande o código".
  ['Aqui é do banco. Informe o código de 6 dígitos que chegou por SMS', 'Pede um código que chegou para você'],
  ['Central de segurança do banco: precisamos da sua senha', 'Diz ser do banco e pede código'],
])('combinação forte: "%s"', (texto, motivo) => {
  const r = verificarDeterministico(texto);
  expect(r.veredito).toBe('golpe');
  if (r.veredito === 'golpe') expect(r.motivos[0]).toBe(motivo);
});
