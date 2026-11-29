import type { MotorVerificacao } from './motor-verificacao.js';
import { AtendenteMastra } from './atendente-mastra.js';
import type { Turno } from '../voz/atendente.js';

const HISTORICO: Turno[] = [
  {
    de: 'assistente',
    texto: 'Oi, aqui é a assistente virtual. Quem fala e o que deseja?',
  },
  { de: 'pessoa', texto: 'Sou a Ana da clínica, confirmando a consulta.' },
];
const CTX = { tratamento: 'dona Maria' };
const NAO_SABE = 'Não deu para saber quem é.';

function montar(
  saida: unknown,
  veredito: 'golpe' | 'sem_certeza' = 'sem_certeza',
) {
  const motor: MotorVerificacao = {
    verificar: vi
      .fn()
      .mockResolvedValue({
        veredito,
        motivos: ['Pede um código por telefone'],
      }),
  };
  const modelo = { classificar: vi.fn().mockResolvedValue(saida) };
  return { atendente: new AtendenteMastra(motor, modelo), motor, modelo };
}

describe('AtendenteMastra', () => {
  it('golpe do motor é final: não chama o modelo', async () => {
    const { atendente, modelo } = montar(
      { decisao: 'legitimo', frase: 'Ana, da clínica, quer a consulta.' },
      'golpe',
    );
    const r = await atendente.responder(HISTORICO, CTX);
    expect(r).toEqual({
      decisao: 'golpe',
      frase: 'Pede um código por telefone.',
    });
    expect(modelo.classificar).not.toHaveBeenCalled();
  });

  it('motor só recebe a fala da pessoa', async () => {
    const { atendente, motor } = montar({ decisao: 'sem_certeza' });
    await atendente.responder(HISTORICO, CTX);
    expect(motor.verificar).toHaveBeenCalledWith(
      'Sou a Ana da clínica, confirmando a consulta.',
    );
  });

  it('golpe do motor sem motivo usável usa a frase padrão', async () => {
    const { atendente } = montar({}, 'golpe');
    const motor: MotorVerificacao = {
      verificar: async () => ({ veredito: 'golpe', motivos: ['É spam'] }),
    };
    const r = await new AtendenteMastra(motor, {
      classificar: vi.fn(),
    }).responder(HISTORICO, CTX);
    expect(r.frase).toBe('Pediu dados por telefone.');
    expect(atendente).toBeDefined();
  });

  it('legítimo com frase boa', async () => {
    const { atendente } = montar({
      decisao: 'legitimo',
      frase: 'Ana, da clínica, quer confirmar a consulta.',
    });
    expect(await atendente.responder(HISTORICO, CTX)).toEqual({
      decisao: 'legitimo',
      frase: 'Ana, da clínica, quer confirmar a consulta.',
    });
  });

  it('mascara CPF na frase', async () => {
    const { atendente } = montar({
      decisao: 'legitimo',
      frase: 'Ana, CPF 123.456.789-09, quer a consulta.',
    });
    const r = await atendente.responder(HISTORICO, CTX);
    expect(r.decisao).toBe('legitimo');
    expect(r.frase).toContain('***');
    expect(r.frase).not.toContain('123');
  });

  it('legítimo com frase inválida vira sem_certeza', async () => {
    const { atendente } = montar({
      decisao: 'legitimo',
      frase: 'É fraude não',
    });
    expect(await atendente.responder(HISTORICO, CTX)).toEqual({
      decisao: 'sem_certeza',
      frase: NAO_SABE,
    });
  });

  it('modelo diz golpe', async () => {
    const { atendente } = montar({
      decisao: 'golpe',
      frase: 'Alguém, do banco, quer a senha.',
    });
    expect(await atendente.responder(HISTORICO, CTX)).toEqual({
      decisao: 'golpe',
      frase: 'Alguém, do banco, quer a senha.',
    });
  });

  it('sem_certeza sempre tem frase', async () => {
    const { atendente } = montar({ decisao: 'sem_certeza' });
    expect(await atendente.responder(HISTORICO, CTX)).toEqual({
      decisao: 'sem_certeza',
      frase: NAO_SABE,
    });
  });

  it('manda o modelo só o texto mascarado', async () => {
    const { atendente, modelo } = montar({ decisao: 'sem_certeza' });
    await atendente.responder(
      [HISTORICO[0], { de: 'pessoa', texto: 'Meu cpf é 123.456.789-09' }],
      CTX,
    );
    const [entrada] = modelo.classificar.mock.calls[0];
    expect(JSON.stringify(entrada)).not.toContain('123.456');
  });

  it('saída fora do schema rejeita', async () => {
    const { atendente } = montar({ frase: 'Sem decisão.' });
    await expect(atendente.responder(HISTORICO, CTX)).rejects.toThrow();
    const { atendente: b } = montar({ decisao: 'continuar' });
    await expect(b.responder(HISTORICO, CTX)).rejects.toThrow();
  });

  it('erro do modelo rejeita', async () => {
    const motor: MotorVerificacao = {
      verificar: async () => ({ veredito: 'sem_certeza', motivos: [] }),
    };
    const a = new AtendenteMastra(motor, {
      classificar: async () => {
        throw new Error('fora do ar');
      },
    });
    await expect(a.responder(HISTORICO, CTX)).rejects.toThrow('fora do ar');
  });
});
