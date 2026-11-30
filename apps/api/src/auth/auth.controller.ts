import { All, Controller, Inject, Req, Res } from '@nestjs/common';
import { fromNodeHeaders } from 'better-auth/node';
import type { Request as PedidoExpress, Response as RespostaExpress } from 'express';

import { type Auth, BETTER_AUTH } from './auth.js';

// Repassa /api/auth/* ao Better Auth. O Nest já leu o corpo JSON; montamos um Request
// novo com ele, em vez de deixar o Better Auth ler o stream de novo.
//
// O app se autentica só pelo token (plugin bearer). Por isso a ponte não repassa cookies
// nem cabeçalhos Sec-Fetch e não devolve set-cookie: o Android guarda cookies sozinho, e um
// cookie antigo (ou o Sec-Fetch do fetch do Node) faz o Better Auth exigir um Origin que um
// app não tem, e a renovação da sessão passaria a dar 403.
@Controller('api/auth')
export class AuthController {
  constructor(@Inject(BETTER_AUTH) private readonly auth: Auth) {}

  @All('*caminho')
  async repassar(@Req() pedido: PedidoExpress, @Res() resposta: RespostaExpress) {
    const url = new URL(pedido.originalUrl, `${pedido.protocol}://${pedido.get('host') ?? 'localhost'}`);
    const headers = fromNodeHeaders(pedido.headers);
    headers.delete('content-length');
    headers.delete('cookie');
    for (const nome of [...headers.keys()]) if (nome.startsWith('sec-fetch-')) headers.delete(nome);
    const temCorpo = pedido.method !== 'GET' && pedido.method !== 'HEAD';
    if (temCorpo) headers.set('content-type', 'application/json');
    const r = await this.auth.handler(
      new Request(url, {
        method: pedido.method,
        headers,
        body: temCorpo ? JSON.stringify(pedido.body ?? {}) : undefined,
      }),
    );
    resposta.status(r.status);
    r.headers.forEach((valor, nome) => {
      if (nome !== 'set-cookie') resposta.setHeader(nome, valor);
    });
    resposta.send(Buffer.from(await r.arrayBuffer()));
  }
}
