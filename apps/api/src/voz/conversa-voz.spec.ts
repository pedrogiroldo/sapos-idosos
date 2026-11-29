import type { Atendente, RespostaAtendente } from './atendente.js';
import { ConversaVoz } from './conversa-voz.js';

const SEM_CERTEZA = 'Não deu para saber quem é.';
const BARRAR = 'Não posso passar esta ligação. Se for importante, fale com a família dela.';
const FRASE = 'Ana, da clínica, quer confirmar sua consulta.';

function atendenteCom(...respostas: (RespostaAtendente | Error)[]) {
  const responder = vi.fn<Atendente['responder']>();
  for (const r of respostas) {
    if (r instanceof Error) responder.mockRejectedValueOnce(r);
    else responder.mockResolvedValueOnce(r);
  }
  return { responder };
}
const continuar: RespostaAtendente = { decisao: 'continuar' };

describe('ConversaVoz', () => {
  it('ignora fala antes de mesclar', async () => {
    const atendente = atendenteCom();
    const conversa = new ConversaVoz(atendente, { tratamento: 'dona Maria' });
    expect(await conversa.aoOuvir('press any key')).toEqual([]);
    expect(atendente.responder).not.toHaveBeenCalled();
  });

  it('aoMesclar apresenta a assistente', () => {
    const conversa = new ConversaVoz(atendenteCom(), { tratamento: 'dona Maria' });
    expect(conversa.aoMesclar()).toEqual([
      {
        tipo: 'falar',
        texto:
          'Oi, aqui é a assistente virtual da dona Maria. Eu sou um programa de computador e atendo as ligações dela. Quem fala e o que deseja?',
      },
    ]);
  });

  it('chama o atendente uma vez, com a abertura e a única fala de quem ligou', async () => {
    const atendente = atendenteCom({ decisao: 'legitimo', frase: FRASE });
    const conversa = new ConversaVoz(atendente, { tratamento: 'dona Maria' });
    const [apresentacao] = conversa.aoMesclar();
    await conversa.aoOuvir('sou a Ana da clínica');
    expect(await conversa.aoOuvir('e mais uma coisa')).toEqual([]);
    expect(atendente.responder).toHaveBeenCalledTimes(1);
    expect(atendente.responder).toHaveBeenCalledWith(
      [
        { de: 'assistente', texto: apresentacao.tipo === 'falar' ? apresentacao.texto : '' },
        { de: 'pessoa', texto: 'sou a Ana da clínica' },
      ],
      { tratamento: 'dona Maria' },
    );
  });

  it('legítimo: pede um momento e decide', async () => {
    const conversa = new ConversaVoz(
      atendenteCom({ decisao: 'legitimo', frase: FRASE }),
      { tratamento: 'dona Maria' },
    );
    conversa.aoMesclar();
    expect(await conversa.aoOuvir('sou a Ana da clínica')).toEqual([
      { tipo: 'falar', texto: 'Um momento, vou chamar.' },
      { tipo: 'decidir', decisao: 'legitimo', frase: FRASE },
    ]);
  });

  it('golpe: barra, decide e encerra', async () => {
    const conversa = new ConversaVoz(
      atendenteCom({ decisao: 'golpe', frase: 'Pede senha do banco.' }),
      { tratamento: 'dona Maria' },
    );
    conversa.aoMesclar();
    expect(await conversa.aoOuvir('preciso da senha')).toEqual([
      { tipo: 'falar', texto: BARRAR },
      { tipo: 'decidir', decisao: 'golpe', frase: 'Pede senha do banco.' },
      { tipo: 'encerrar' },
    ]);
  });

  it('sem certeza do atendente: pede um momento e decide', async () => {
    const conversa = new ConversaVoz(atendenteCom({ decisao: 'sem_certeza' }), { tratamento: 'x' });
    conversa.aoMesclar();
    expect(await conversa.aoOuvir('hum')).toEqual([
      { tipo: 'falar', texto: 'Um momento, vou chamar.' },
      { tipo: 'decidir', decisao: 'sem_certeza', frase: SEM_CERTEZA },
    ]);
  });

  it('a frase tem no máximo 90 caracteres', async () => {
    const conversa = new ConversaVoz(
      atendenteCom({ decisao: 'legitimo', frase: 'a'.repeat(200) }),
      { tratamento: 'x' },
    );
    conversa.aoMesclar();
    const saidas = await conversa.aoOuvir('oi');
    const decidir = saidas.find((s) => s.tipo === 'decidir');
    expect(decidir && decidir.tipo === 'decidir' && decidir.frase.length).toBe(90);
  });

  it('"continuar" do atendente vira "sem certeza", dita com um momento', async () => {
    const conversa = new ConversaVoz(atendenteCom(continuar), { tratamento: 'x' });
    conversa.aoMesclar();
    expect(await conversa.aoOuvir('alô')).toEqual([
      { tipo: 'falar', texto: 'Um momento, vou chamar.' },
      { tipo: 'decidir', decisao: 'sem_certeza', frase: SEM_CERTEZA },
    ]);
    expect(await conversa.aoOuvir('alô de novo')).toEqual([]);
  });

  it('atendente que lança decide "sem certeza" e pede um momento', async () => {
    const conversa = new ConversaVoz(atendenteCom(new Error('IA fora do ar')), { tratamento: 'x' });
    conversa.aoMesclar();
    expect(await conversa.aoOuvir('oi')).toEqual([
      { tipo: 'falar', texto: 'Um momento, vou chamar.' },
      { tipo: 'decidir', decisao: 'sem_certeza', frase: SEM_CERTEZA },
    ]);
  });

  it('aoEsgotarTempo pede um momento, decide "sem certeza" e depois ignora as falas', async () => {
    const atendente = atendenteCom(continuar);
    const conversa = new ConversaVoz(atendente, { tratamento: 'x' });
    conversa.aoMesclar();
    expect(conversa.aoEsgotarTempo()).toEqual([
      { tipo: 'falar', texto: 'Um momento, vou chamar.' },
      { tipo: 'decidir', decisao: 'sem_certeza', frase: SEM_CERTEZA },
    ]);
    expect(await conversa.aoOuvir('oi')).toEqual([]);
    expect(atendente.responder).not.toHaveBeenCalled();
    expect(conversa.aoEsgotarTempo()).toEqual([]);
  });

  it('aoCair decide "sem certeza" sem falar', () => {
    const conversa = new ConversaVoz(atendenteCom(), { tratamento: 'x' });
    conversa.aoMesclar();
    expect(conversa.aoCair()).toEqual([{ tipo: 'decidir', decisao: 'sem_certeza', frase: SEM_CERTEZA }]);
    expect(conversa.aoCair()).toEqual([]);
  });

  it('fala que chega depois de 30 s da mesclagem conta como tempo esgotado', async () => {
    let agora = 1_000;
    const atendente = atendenteCom(continuar);
    const conversa = new ConversaVoz(atendente, { tratamento: 'x' }, () => agora);
    conversa.aoMesclar();
    agora += 30_000;
    expect(await conversa.aoOuvir('oi')).toEqual([
      { tipo: 'falar', texto: 'Um momento, vou chamar.' },
      { tipo: 'decidir', decisao: 'sem_certeza', frase: SEM_CERTEZA },
    ]);
    expect(atendente.responder).not.toHaveBeenCalled();
  });

  it('resultado "recusou" avisa e encerra; "atendeu" só encerra', () => {
    const recusou = new ConversaVoz(atendenteCom(), { tratamento: 'x' });
    expect(recusou.aoResultado('recusou')).toEqual([
      { tipo: 'falar', texto: 'Ela não pode atender agora. Tente mais tarde.' },
      { tipo: 'encerrar' },
    ]);
    const atendeu = new ConversaVoz(atendenteCom(), { tratamento: 'x' });
    expect(atendeu.aoResultado('atendeu')).toEqual([{ tipo: 'encerrar' }]);
  });

  it('depois de barrar, o resultado não repete a despedida', async () => {
    const conversa = new ConversaVoz(atendenteCom({ decisao: 'golpe', frase: 'x' }), { tratamento: 'x' });
    conversa.aoMesclar();
    await conversa.aoOuvir('oi');
    expect(conversa.aoResultado('recusou')).toEqual([]);
  });

  it('resultados "desistiu" e "falhou" só encerram', () => {
    expect(new ConversaVoz(atendenteCom(), { tratamento: 'x' }).aoResultado('desistiu')).toEqual([{ tipo: 'encerrar' }]);
    expect(new ConversaVoz(atendenteCom(), { tratamento: 'x' }).aoResultado('falhou')).toEqual([{ tipo: 'encerrar' }]);
  });
});
