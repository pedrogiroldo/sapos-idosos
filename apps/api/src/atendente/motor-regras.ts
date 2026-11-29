import { Injectable } from '@nestjs/common';
import { mascarar, verificarDeterministico } from '@sapos/regras';

import type { MotorVerificacao, ResultadoMotor } from './motor-verificacao.js';

// Minúsculas e sem acento, para as expressões abaixo.
function simplificar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

const PEDE_CODIGO_SENHA_PIX =
  /\b(codigo|senha|pix|transferencia|transferir|token)\b/;
const DIZ_SER_DE_ORGAO = /\b(banco|inss|central de seguranca)\b/;
const PEDE_DADO_OU_ACAO =
  /\b(confirm\w*|informe|informar|passe|passar|envie|enviar|mande|mandar|digite|digitar|instale|instalar|clique|acesse|cpf|cartao|conta)\b/;

// Sobre o texto mascarado das regras compartilhadas: nunca devolve "parece_seguro".
@Injectable()
export class MotorRegras implements MotorVerificacao {
  async verificar(texto: string): Promise<ResultadoMotor> {
    const mascarado = mascarar(texto);
    const regras = verificarDeterministico(mascarado);
    if (regras.veredito === 'golpe')
      return { veredito: 'golpe', tipo: regras.tipo, motivos: regras.motivos };

    const simples = simplificar(mascarado);
    if (PEDE_CODIGO_SENHA_PIX.test(simples)) {
      return {
        veredito: 'golpe',
        tipo: 'codigo_verificacao',
        motivos: ['Pede código, senha ou Pix por telefone'],
      };
    }
    if (DIZ_SER_DE_ORGAO.test(simples) && PEDE_DADO_OU_ACAO.test(simples)) {
      return {
        veredito: 'golpe',
        tipo: 'falso_banco',
        motivos: ['Diz ser do banco ou do INSS e pede dados'],
      };
    }
    return { veredito: 'sem_certeza', motivos: [] };
  }
}
