import { createHash } from 'node:crypto';

import { Body, Controller, ForbiddenException, Header, Headers, HttpCode, Inject, Logger, Post } from '@nestjs/common';
import { LIMITE_TEXTO } from '@sapos/regras';
import twilio from 'twilio';

import { VerificacaoService } from '../verificacao/verificacao.service.js';
import { ENVIADOR_WHATSAPP, type EnviadorWhatsapp } from './enviador-whatsapp.js';
import { formatarResposta, RESPOSTA_COMO_USAR, RESPOSTA_MUITO_LONGA } from './formatar.js';

const TAMANHO_MINIMO = 15;

@Controller('whatsapp')
export class WhatsappController {
  private readonly log = new Logger(WhatsappController.name);

  constructor(
    private readonly verificacao: VerificacaoService,
    @Inject(ENVIADOR_WHATSAPP) private readonly enviador: EnviadorWhatsapp,
  ) {}

  // A Twilio desiste em ~15 s: responde na hora e manda o veredito depois, pela API REST.
  @Post('webhook')
  @HttpCode(200)
  @Header('content-type', 'text/xml')
  receber(@Headers('x-twilio-signature') assinatura: string | undefined, @Body() corpo: Record<string, string>) {
    const token = process.env.TWILIO_AUTH_TOKEN ?? '';
    const url = process.env.TWILIO_WEBHOOK_URL ?? '';
    if (!token || !assinatura || !twilio.validateRequest(token, assinatura, url, corpo)) {
      throw new ForbiddenException();
    }
    void this.responder(corpo.From, corpo.Body ?? '');
    return '<Response></Response>';
  }

  private async responder(para: string, texto: string) {
    try {
      const limpo = texto.trim();
      let resposta: string;
      if (limpo.length < TAMANHO_MINIMO || /^join\b/i.test(limpo)) resposta = RESPOSTA_COMO_USAR;
      else if (limpo.length > LIMITE_TEXTO) resposta = RESPOSTA_MUITO_LONGA;
      else resposta = formatarResposta(await this.verificacao.verificar(limpo, 'whatsapp'));
      await this.enviador.enviar(para, resposta);
    } catch (erro) {
      // O número nunca vai para o log: só um resumo com sal.
      const quem = createHash('sha256').update(`${process.env.HASH_SALT ?? ''}${para}`).digest('hex').slice(0, 12);
      // A mensagem de erro da Twilio pode citar o número: no log vai só o código.
      const codigo = (erro as { code?: unknown }).code ?? (erro as Error).name;
      this.log.error(`Não respondeu ${quem}: erro ${String(codigo)}`);
    }
  }
}
