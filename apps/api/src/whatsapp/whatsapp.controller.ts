import { createHash } from 'node:crypto';

import {
  Body,
  Controller,
  ForbiddenException,
  Headers,
  HttpCode,
  Inject,
  Logger,
  Post,
  type RawBodyRequest,
  Req,
} from '@nestjs/common';
import { LIMITE_TEXTO } from '@sapos/regras';
import type { Request } from 'express';

import { VerificacaoService } from '../verificacao/verificacao.service.js';
import { assinaturaWahaValida } from './assinatura-waha.js';
import { ENVIADOR_WHATSAPP, type EnviadorWhatsapp } from './enviador-whatsapp.js';
import { formatarResposta, RESPOSTA_COMO_USAR, RESPOSTA_MUITO_LONGA } from './formatar.js';

const TAMANHO_MINIMO = 15;

// Só mensagens de uma pessoa para o número: nada de grupos, status, canais ou do próprio número.
function mensagemParaResponder(evento: unknown): { de: string; texto: string } | undefined {
  if (typeof evento !== 'object' || evento === null) return undefined;
  const { event, payload } = evento as { event?: unknown; payload?: unknown };
  if (event !== 'message' || typeof payload !== 'object' || payload === null) return undefined;
  const { from, fromMe, body } = payload as { from?: unknown; fromMe?: unknown; body?: unknown };
  if (typeof from !== 'string' || fromMe === true) return undefined;
  if (from.endsWith('@g.us') || from.endsWith('@newsletter') || from === 'status@broadcast') return undefined;
  return { de: from, texto: typeof body === 'string' ? body : '' };
}

@Controller('whatsapp')
export class WhatsappController {
  private readonly log = new Logger(WhatsappController.name);

  constructor(
    private readonly verificacao: VerificacaoService,
    @Inject(ENVIADOR_WHATSAPP) private readonly enviador: EnviadorWhatsapp,
  ) {}

  // Responde na hora e manda o veredito depois, pelo WAHA, para o webhook não esperar a IA.
  @Post('webhook')
  @HttpCode(200)
  receber(
    @Headers('x-webhook-hmac') assinatura: string | undefined,
    @Req() req: RawBodyRequest<Request>,
    @Body() evento: unknown,
  ) {
    if (!assinaturaWahaValida(req.rawBody, assinatura, process.env.WAHA_HMAC_KEY ?? '')) {
      throw new ForbiddenException();
    }
    const mensagem = mensagemParaResponder(evento);
    if (mensagem) void this.responder(mensagem.de, mensagem.texto);
    return {};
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
      // A mensagem de erro pode citar o número: no log vai só o código.
      const codigo = (erro as { code?: unknown }).code ?? (erro as Error).name;
      this.log.error(`Não respondeu ${quem}: erro ${String(codigo)}`);
    }
  }
}
