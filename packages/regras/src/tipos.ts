import { z } from 'zod';

export const TIPOS_GOLPE = [
  'falso_banco',
  'falso_parente',
  'falso_inss',
  'pix_urgente',
  'codigo_verificacao',
  'link_falso',
  'outro',
] as const;
export const tipoGolpeSchema = z.enum(TIPOS_GOLPE);
export type TipoGolpe = z.infer<typeof tipoGolpeSchema>;

// "Seguro" não existe: o máximo é "parece seguro".
export const vereditoSchema = z.enum(['golpe', 'parece_seguro', 'sem_certeza']);
export type Veredito = z.infer<typeof vereditoSchema>;

export type SinalId =
  | 'troca_numero'
  | 'pedido_dinheiro'
  | 'urgencia'
  | 'promessa'
  | 'autoridade_banco'
  | 'autoridade_inss'
  | 'codigo'
  | 'pedido_envio'
  | 'ameaca'
  | 'premio'
  | 'link'
  | 'encurtador'
  | 'dominio_golpe'
  | 'dominio_parecido'
  | 'instrucao_ia'
  | 'entrega_taxa'
  | 'emprego_falso'
  | 'pedido_intimo';

export type Sinal = { id: SinalId; motivo: string };

export const resultadoVerificacaoSchema = z.object({
  veredito: vereditoSchema,
  tipo: tipoGolpeSchema.optional(),
  frase: z.string().min(1),
  motivos: z.array(z.string().min(1)).max(3),
  origem: z.enum(['regras', 'ia']),
});
export type ResultadoVerificacao = z.infer<typeof resultadoVerificacaoSchema>;

// O que a IA devolve: o mesmo resultado, sem a origem (quem preenche é a API).
export const respostaIaSchema = resultadoVerificacaoSchema.omit({ origem: true });
export type RespostaIa = z.infer<typeof respostaIaSchema>;

// Mensagens maiores que isso não vão para a IA.
export const LIMITE_TEXTO = 4000;
