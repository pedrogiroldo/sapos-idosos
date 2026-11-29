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

// Só vale quando há um PEDIDO: quem liga manda a pessoa dar, confirmar ou fazer algo sensível.
const PEDE_DADO_SENSIVEL =
  /\b(passe|passa|informe|informa|confirme|confirma|diga|fale|envie|mande|digite|dite|forneca)\b[^.!?]{0,40}\b(codigo|senha|token|cartao|dados|cpf)\b/;
const PEDE_DINHEIRO =
  /\b(faca|fazer|faz|realize|efetue)\b[^.!?]{0,30}\b(pix|transferencia|deposito|pagamento)\b/;
const PEDE_ACESSO_REMOTO =
  /\b(instale|baixe|instalar|baixar)\b[^.!?]{0,30}\b(aplicativo|app|programa)\b|anydesk|teamviewer|acesso remoto/;
const DIZ_SER_DE_ORGAO =
  /\b(banco|inss|central de seguranca|receita|policia|operadora)\b/;
const PEDE_DADO_OU_ACAO =
  /\b(confirme|informe|passe|envie|mande|digite|instale|clique|acesse|deposite|transfira|pague|cpf|senha|codigo)\b/;

// Sobre o texto mascarado das regras compartilhadas: nunca devolve "parece_seguro".
@Injectable()
export class MotorRegras implements MotorVerificacao {
  async verificar(texto: string): Promise<ResultadoMotor> {
    const mascarado = mascarar(texto);
    const regras = verificarDeterministico(mascarado);
    if (regras.veredito === 'golpe')
      return { veredito: 'golpe', tipo: regras.tipo, motivos: regras.motivos };

    const simples = simplificar(mascarado);
    if (PEDE_DADO_SENSIVEL.test(simples) || PEDE_DINHEIRO.test(simples)) {
      return {
        veredito: 'golpe',
        tipo: 'codigo_verificacao',
        motivos: ['Pede código, senha, dados ou Pix por telefone'],
      };
    }
    if (PEDE_ACESSO_REMOTO.test(simples)) {
      return {
        veredito: 'golpe',
        tipo: 'outro',
        motivos: ['Pede para instalar um programa'],
      };
    }
    if (DIZ_SER_DE_ORGAO.test(simples) && PEDE_DADO_OU_ACAO.test(simples)) {
      return {
        veredito: 'golpe',
        tipo: 'falso_banco',
        motivos: ['Diz ser de um órgão e pede dados'],
      };
    }
    return { veredito: 'sem_certeza', motivos: [] };
  }
}
