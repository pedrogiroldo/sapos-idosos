import { Inject, Injectable } from '@nestjs/common';
import { mascarar } from '@sapos/regras';

import type { Atendente, RespostaAtendente, Turno } from '../voz/atendente.js';
import {
  CLASSIFICADOR_ATENDENTE,
  type ClassificadorAtendente,
  respostaAtendenteSchema,
} from './classificador-atendente.js';
import { limparFrase } from './frase.js';
import {
  MOTOR_VERIFICACAO,
  type MotorVerificacao,
} from './motor-verificacao.js';
import { montarEntrada } from './prompt.js';

export const FRASE_SEM_CERTEZA = 'Não deu para saber quem é.';
const FRASE_GOLPE_PADRAO = 'Pediu dados por telefone.';

// Lê a única resposta de quem ligou e classifica. Nada do que a pessoa disse é guardado ou registrado.
@Injectable()
export class AtendenteMastra implements Atendente {
  constructor(
    @Inject(MOTOR_VERIFICACAO) private readonly motor: MotorVerificacao,
    @Inject(CLASSIFICADOR_ATENDENTE)
    private readonly classificador: ClassificadorAtendente,
  ) {}

  async responder(
    historico: Turno[],
    ctx: { tratamento: string },
  ): Promise<RespostaAtendente> {
    const fala = historico
      .filter((t) => t.de === 'pessoa')
      .map((t) => t.texto)
      .join(' ');

    // Golpe pelas regras vale: o modelo nem é chamado e não pode aprovar.
    const regras = await this.motor.verificar(fala);
    if (regras.veredito === 'golpe') {
      return {
        decisao: 'golpe',
        frase: limparFrase(regras.motivos[0]) ?? FRASE_GOLPE_PADRAO,
      };
    }

    const bruta = await this.classificador.classificar(
      montarEntrada(historico, ctx, mascarar),
    );
    const saida = respostaAtendenteSchema.parse(bruta);
    const frase = limparFrase(saida.frase);

    if (saida.decisao === 'legitimo') {
      return frase
        ? { decisao: 'legitimo', frase }
        : { decisao: 'sem_certeza', frase: FRASE_SEM_CERTEZA };
    }
    if (saida.decisao === 'golpe')
      return { decisao: 'golpe', frase: frase ?? FRASE_GOLPE_PADRAO };
    return { decisao: 'sem_certeza', frase: frase ?? FRASE_SEM_CERTEZA };
  }
}
