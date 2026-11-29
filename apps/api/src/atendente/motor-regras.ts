import { Injectable } from '@nestjs/common';
import {
  mascarar,
  type TipoGolpe,
  verificarDeterministico,
} from '@sapos/regras';

import type { MotorVerificacao, ResultadoMotor } from './motor-verificacao.js';

// Minúsculas e sem acento, para as expressões abaixo.
function simplificar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

// Rede de ALTA PRECISÃO: só diz golpe nos casos claros; o resto vai para o modelo como sem_certeza.
const PEDIDO = String.raw`\b(confirm\w*|inform\w*|pass[ae]\w*|diga|dizer|fal[ae]\w*|envi\w*|mand\w*|digit\w*|dit\w*|fornec\w*|faca|faz|fazer|realiz\w*|efetu\w*|transfer\w*|deposit\w*|pag[ue]\w*)\b`;
const ALVO_SENSIVEL = String.raw`\b(codigo|senha|token|cartao|dados|cpf|pix|transferencia|deposito|pagamento)\b`;

// 1. Diz ser autoridade (banco, INSS, polícia...) e pede dado ou dinheiro.
const AUTORIDADE =
  /\b(banco|gerente|inss|central de seguranca|receita federal|policia|setor de fraudes)\b/;
const PEDE_ALGO_SENSIVEL = new RegExp(`${PEDIDO}[^.!?]{0,40}${ALVO_SENSIVEL}`);
// 2. Pede o código que chegou/enviado, ou senha do banco/cartão/aplicativo, ou token.
const CODIGO_ENVIADO =
  /\bcodigo\b[^.!?]{0,30}\b(que chegou|que eu enviei|que te enviei|que vou enviar|de verificacao|de confirmacao|de seguranca|por sms|no whatsapp)\b/;
const SENHA_SENSIVEL = /\b(senha do (banco|cartao|aplicativo)|token)\b/;
const VERBO_PEDIDO = new RegExp(PEDIDO);
// 3. Acesso remoto: instalar app ou programa de controle.
const ACESSO_REMOTO =
  /\b(instale|baixe|instalar|baixar)\b[^.!?]{0,30}\b(aplicativo|app|programa)\b|anydesk|teamviewer|acesso remoto/;
// 4. Número novo junto com pedido de dinheiro.
const NUMERO_NOVO = /\b(troquei de numero|mudei de numero|numero novo)\b/;
const DINHEIRO = /\b(pix|transferencia|deposito|dinheiro|boleto)\b/;
// 5. Ordem de dinheiro com pressa ou segredo.
const ORDEM_DINHEIRO =
  /\b(faca|faz|fazer|manda|mande|transfere|transfira|deposita|deposite)\b[^.!?]{0,30}\b(pix|transferencia|deposito|reais)\b/;
const PRESSA_OU_SEGREDO =
  /\b(agora|urgente|ja|hoje ainda|nao conta pra ninguem|nao desliga)\b/;

// Sobre o texto mascarado das regras compartilhadas: nunca devolve "parece_seguro".
@Injectable()
export class MotorRegras implements MotorVerificacao {
  async verificar(texto: string): Promise<ResultadoMotor> {
    const mascarado = mascarar(texto);
    const regras = verificarDeterministico(mascarado);
    if (regras.veredito === 'golpe')
      return { veredito: 'golpe', tipo: regras.tipo, motivos: regras.motivos };

    const simples = simplificar(mascarado);
    const motivo = this.motivo(simples);
    if (motivo)
      return { veredito: 'golpe', tipo: motivo.tipo, motivos: [motivo.texto] };
    return { veredito: 'sem_certeza', motivos: [] };
  }

  private motivo(t: string): { tipo: TipoGolpe; texto: string } | null {
    if (AUTORIDADE.test(t) && PEDE_ALGO_SENSIVEL.test(t)) {
      return {
        tipo: 'falso_banco',
        texto: 'Diz ser de um órgão e pede dados ou dinheiro',
      };
    }
    if (
      (CODIGO_ENVIADO.test(t) || SENHA_SENSIVEL.test(t)) &&
      VERBO_PEDIDO.test(t)
    ) {
      return {
        tipo: 'codigo_verificacao',
        texto: 'Pede um código ou uma senha',
      };
    }
    if (ACESSO_REMOTO.test(t))
      return { tipo: 'outro', texto: 'Pede para instalar um programa' };
    if (NUMERO_NOVO.test(t) && DINHEIRO.test(t)) {
      return { tipo: 'falso_parente', texto: 'Número novo pedindo dinheiro' };
    }
    if (ORDEM_DINHEIRO.test(t) && PRESSA_OU_SEGREDO.test(t)) {
      return { tipo: 'pix_urgente', texto: 'Manda fazer Pix com pressa' };
    }
    return null;
  }
}
