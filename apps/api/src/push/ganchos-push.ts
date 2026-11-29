import { Injectable } from '@nestjs/common';
import type { Evento } from '@sapos/contratos';

// Pontos onde o push (abordagem B da spec) vai entrar. Nesta rodada não fazem nada:
// o celular do idoso busca a configuração sozinho a cada minuto.
@Injectable()
export class GanchosPush {
  async aoMudarConfig(_idosoId: string): Promise<void> {}

  async aoReceberEventos(_idosoId: string, _eventos: Evento[]): Promise<void> {}
}
