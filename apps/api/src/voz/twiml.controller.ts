import { Body, Controller, Header, Headers, HttpCode, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import twilio from 'twilio';

import { ChamadasService } from '../chamadas/chamadas.service.js';
import { validarAssinatura } from './assinatura-twilio.js';

const STATUS_FINAIS = new Set(['completed', 'failed', 'busy', 'no-answer']);

type Formulario = Record<string, string>;

// Liga a ligação ao nosso WebSocket pelo ConversationRelay, com o id da chamada como parâmetro.
function conversationRelay(chamada: string): string {
  const resposta = new twilio.twiml.VoiceResponse();
  const base = process.env.URL_PUBLICA ?? '';
  const relay = resposta
    .connect({ action: `${base}/voz/fim` })
    .conversationRelay({
      url: `${base.replace(/^http/, 'ws')}/voz/ws`,
      language: 'pt-BR',
      // Voz e reconhecimento configuráveis por .env; lidos a cada pedido, só quando definidos.
      ...(process.env.VOZ_TTS_PROVIDER ? { ttsProvider: process.env.VOZ_TTS_PROVIDER } : {}),
      ...(process.env.VOZ_TTS_VOICE ? { voice: process.env.VOZ_TTS_VOICE } : {}),
      ...(process.env.VOZ_STT_PROVIDER ? { transcriptionProvider: process.env.VOZ_STT_PROVIDER } : {}),
    });
  relay.parameter({ name: 'chamada', value: chamada });
  return resposta.toString();
}

@Controller('voz')
export class TwimlController {
  constructor(private readonly chamadas: ChamadasService) {}

  // Conecta a ligação ao nosso WebSocket pelo ConversationRelay. Sem `welcomeGreeting`:
  // quem fala primeiro é a assistente, só depois de o idoso atender e a ligação ser mesclada.
  @Post('twiml')
  @HttpCode(200)
  @Header('content-type', 'text/xml')
  async twiml(
    @Headers('x-twilio-signature') assinatura: string | undefined,
    @Req() req: Request,
    @Body() corpo: Formulario,
    @Query('chamada') chamada?: string,
  ): Promise<string> {
    validarAssinatura(assinatura, req.originalUrl, corpo);
    if (typeof chamada !== 'string' || !(await this.chamadas.buscarParaVoz(chamada))) {
      const resposta = new twilio.twiml.VoiceResponse();
      resposta.hangup();
      return resposta.toString();
    }
    return conversationRelay(chamada);
  }

  // URL de voz do número da assistente: o celular do idoso ligou (modo "ligar"). From = idoso.
  @Post('entrada')
  @HttpCode(200)
  @Header('content-type', 'text/xml')
  async entrada(
    @Headers('x-twilio-signature') assinatura: string | undefined,
    @Req() req: Request,
    @Body() corpo: Formulario,
  ): Promise<string> {
    validarAssinatura(assinatura, req.originalUrl, corpo);
    const chamada = await this.chamadas.chamadaDeEntrada(corpo?.From, corpo?.CallSid);
    if (chamada) return conversationRelay(chamada);
    const resposta = new twilio.twiml.VoiceResponse();
    resposta.say({ language: 'pt-BR' }, 'Este número é da assistente de proteção. Não há nada para atender agora.');
    resposta.hangup();
    return resposta.toString();
  }

  // Roteiro do teste de instalação: só fala e espera, sem ConversationRelay.
  @Post('twiml-teste')
  @HttpCode(200)
  @Header('content-type', 'text/xml')
  twimlTeste(
    @Headers('x-twilio-signature') assinatura: string | undefined,
    @Req() req: Request,
    @Body() corpo: Formulario,
  ): string {
    validarAssinatura(assinatura, req.originalUrl, corpo);
    const resposta = new twilio.twiml.VoiceResponse();
    resposta.say({ language: 'pt-BR' }, 'Teste da assistente.');
    resposta.pause({ length: 20 });
    return resposta.toString();
  }

  // A Twilio pede esta URL quando o ConversationRelay termina (nós mandamos `end`).
  @Post('fim')
  @HttpCode(200)
  @Header('content-type', 'text/xml')
  fim(
    @Headers('x-twilio-signature') assinatura: string | undefined,
    @Req() req: Request,
    @Body() corpo: Formulario,
  ): string {
    validarAssinatura(assinatura, req.originalUrl, corpo);
    const resposta = new twilio.twiml.VoiceResponse();
    resposta.hangup();
    return resposta.toString();
  }

  @Post('status')
  @HttpCode(204)
  async status(
    @Headers('x-twilio-signature') assinatura: string | undefined,
    @Req() req: Request,
    @Body() corpo: Formulario,
  ): Promise<void> {
    validarAssinatura(assinatura, req.originalUrl, corpo);
    if (STATUS_FINAIS.has(corpo.CallStatus) && corpo.CallSid) await this.chamadas.encerrarPorTwilio(corpo.CallSid);
  }
}
