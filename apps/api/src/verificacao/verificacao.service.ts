import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  comoResultado,
  FRASE_SEM_CERTEZA,
  mascarar,
  normalizar,
  respostaIaSchema,
  type ResultadoVerificacao,
  verificarDeterministico,
} from '@sapos/regras';

import { PrismaService } from '../prisma/prisma.service.js';
import { CLASSIFICADOR_IA, type ClassificadorIa } from './classificador-ia.js';

export type Canal = 'app' | 'whatsapp';

export const TEMPO_MAXIMO_IA_MS = 12_000;

const SEM_CERTEZA_IA: ResultadoVerificacao = {
  veredito: 'sem_certeza',
  frase: FRASE_SEM_CERTEZA,
  motivos: [],
  origem: 'ia',
};

// O prompt pede, mas só esta checagem garante: nada de "é seguro" nem jargão na tela do idoso.
const PROIBIDO = /(?<!nao )\b(e|esta) (totalmente |100% |completamente )?segur[oa]\b|phishing|\bspam\b|fraude|malware|\bscam\b|malicios/;
const temTextoProibido = (r: { frase: string; motivos: string[] }) =>
  [r.frase, ...r.motivos].some((t) => PROIBIDO.test(normalizar(t)));

// Único caminho de verificação, usado pelo app e pelo WhatsApp.
@Injectable()
export class VerificacaoService {
  private readonly log = new Logger(VerificacaoService.name);

  constructor(
    @Inject(CLASSIFICADOR_IA) private readonly classificador: ClassificadorIa,
    private readonly prisma: PrismaService,
  ) {}

  async verificar(texto: string, canal: Canal): Promise<ResultadoVerificacao> {
    // Mascara de novo por garantia: nada com CPF, telefone ou cartão vai para a IA ou o banco.
    const mascarado = mascarar(texto);
    const regras = verificarDeterministico(mascarado);
    const resultado =
      regras.veredito === 'golpe' ? comoResultado(regras) : await this.perguntarIa(mascarado, regras.sinais);
    await this.gravar(mascarado, resultado, canal);
    return resultado;
  }

  private async perguntarIa(
    texto: string,
    sinais: Parameters<ClassificadorIa['classificar']>[0]['sinais'],
  ): Promise<ResultadoVerificacao> {
    const controle = new AbortController();
    let relogio: ReturnType<typeof setTimeout> | undefined;
    try {
      const resposta = await Promise.race([
        this.classificador.classificar({ texto, sinais }, controle.signal),
        new Promise<never>((_, rejeitar) => {
          relogio = setTimeout(() => {
            controle.abort();
            rejeitar(new Error('IA demorou demais'));
          }, TEMPO_MAXIMO_IA_MS);
        }),
      ]);
      const validada = respostaIaSchema.safeParse(resposta);
      if (!validada.success || temTextoProibido(validada.data)) return SEM_CERTEZA_IA;
      // Trava: se as regras viram algo suspeito, a IA não pode dizer "parece seguro".
      if (validada.data.veredito === 'parece_seguro' && sinais.length > 0) {
        return { ...validada.data, veredito: 'sem_certeza', frase: FRASE_SEM_CERTEZA, origem: 'ia' };
      }
      return { ...validada.data, origem: 'ia' };
    } catch (erro) {
      this.log.warn(`IA indisponível: ${(erro as Error).message}`);
      return SEM_CERTEZA_IA;
    } finally {
      clearTimeout(relogio);
    }
  }

  private async gravar(textoMascarado: string, r: ResultadoVerificacao, canal: Canal) {
    try {
      await this.prisma.verificacao.create({
        data: { textoMascarado, veredito: r.veredito, tipo: r.tipo ?? null, origem: r.origem, canal },
      });
    } catch (erro) {
      this.log.error(`Não gravou a verificação: ${(erro as Error).message}`);
    }
  }
}
