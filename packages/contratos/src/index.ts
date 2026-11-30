// Contrato entre o app (modos idoso e responsável) e a API.
// Spec: docs/superpowers/specs/2026-11-29-modo-responsavel-design.md
import { z } from 'zod';

export const esquemaTipoGolpe = z.enum([
  'falso_banco',
  'falso_parente',
  'falso_inss',
  'pix_urgente',
  'codigo_verificacao',
  'link_falso',
  'outro',
]);
export type TipoGolpe = z.infer<typeof esquemaTipoGolpe>;

export const esquemaRegra = z.enum(['avisar', 'bloquear']);
export type Regra = z.infer<typeof esquemaRegra>;

export const esquemaVeredito = z.enum(['golpe', 'parece_seguro', 'sem_certeza']);
export type Veredito = z.infer<typeof esquemaVeredito>;

export const esquemaFuncao = z.enum(['ligar', 'mensagens', 'video', 'fotos', 'camera']);
export type Funcao = z.infer<typeof esquemaFuncao>;

export const esquemaEstadoProtecao = z.object({
  telaInicial: z.boolean(),
  triagem: z.boolean(),
  avisar: z.boolean(),
  // Passos da leitura de mensagens do WhatsApp. Opcionais: versões antigas do app não mandam.
  leitorWhatsapp: z.boolean().optional(),
  responsavel: z.boolean().optional(),
  encerrar: z.boolean(),
});
export type EstadoProtecao = z.infer<typeof esquemaEstadoProtecao>;

const telefoneE164 = z.string().regex(/^\+55\d{10,11}$/);

export const esquemaContato = z.object({
  id: z.string().min(1),
  nome: z.string().trim().min(1).max(30),
  parentesco: z.string().trim().max(20),
  telefone: telefoneE164,
  cor: esquemaFuncao,
  ajuda: z.boolean(),
});
export type Contato = z.infer<typeof esquemaContato>;

const semRepetir = <T>(lista: T[]) => new Set(lista).size === lista.length;

export const esquemaConfigEntrada = z.object({
  regraLigacoes: esquemaRegra,
  numerosExtras: z.array(telefoneE164).max(50),
  funcoes: z.array(esquemaFuncao).max(6).refine(semRepetir, 'Função repetida'),
  contatos: z.array(esquemaContato).max(5),
});
export type ConfigEntrada = z.infer<typeof esquemaConfigEntrada>;

export const esquemaConfigIdoso = esquemaConfigEntrada.extend({
  versao: z.number().int().min(1),
});
export type ConfigIdoso = z.infer<typeof esquemaConfigIdoso>;

const baseEvento = { id: z.string().min(1), ocorridoEm: z.iso.datetime() };

export const esquemaEvento = z.discriminatedUnion('tipo', [
  z.object({ ...baseEvento, tipo: z.literal('ligacao_avisada'), dados: z.object({ tipoGolpe: esquemaTipoGolpe }) }),
  z.object({ ...baseEvento, tipo: z.literal('ligacao_bloqueada'), dados: z.object({ tipoGolpe: esquemaTipoGolpe }) }),
  // Leitura do WhatsApp: só o tipo e a hora; nada da conversa sai do celular.
  // Bloqueada: WhatsApp, Facebook e SMS pausados até o responsável liberar. Avisada: só a notificação.
  z.object({ ...baseEvento, tipo: z.literal('mensagem_bloqueada'), dados: z.object({ tipoGolpe: esquemaTipoGolpe }) }),
  z.object({ ...baseEvento, tipo: z.literal('mensagem_avisada'), dados: z.object({ tipoGolpe: esquemaTipoGolpe }) }),
  z.object({
    ...baseEvento,
    tipo: z.literal('alerta_respondido'),
    dados: z.object({ eventoId: z.string().min(1), resposta: z.enum(['nao_atender', 'atender']) }),
  }),
  // Reservado para a #2 (verificador "Isso é golpe?").
  z.object({
    ...baseEvento,
    tipo: z.literal('mensagem_conferida'),
    dados: z.object({ veredito: esquemaVeredito, tipoGolpe: esquemaTipoGolpe.optional() }),
  }),
  // Reservado para a #3 (pedir ajuda à família).
  z.object({ ...baseEvento, tipo: z.literal('pedido_ajuda'), dados: z.object({ contatoId: z.string().min(1) }) }),
]);
export type Evento = z.infer<typeof esquemaEvento>;

export const esquemaCorpoSincronizar = z.object({
  estado: esquemaEstadoProtecao,
  regraAtual: esquemaRegra,
  versaoBase: z.number().int().min(0),
  versaoConfig: z.number().int().min(0),
  eventos: z.array(esquemaEvento),
});
export type CorpoSincronizar = z.infer<typeof esquemaCorpoSincronizar>;

// Código de destravar: o celular do idoso guarda só o sal e o hash (PBKDF2), nunca o código em texto.
export const esquemaDestravar = z.object({ sal: z.string().min(1), hash: z.string().min(1) });
export type Destravar = z.infer<typeof esquemaDestravar>;

export type RespostaSincronizar = {
  eventosRecebidos: string[];
  config: ConfigIdoso | null;
  destravar: Destravar | null;
};

export type PareamentoAtual = { pareado: boolean; totalResponsaveis: number; destravar: Destravar | null };

// Código em texto, mostrado só para o responsável (nunca vai para o celular do idoso).
export type CodigoDestravar = { codigoDestravar: string };

export type Acompanhado = {
  idosoId: string;
  apelido: string;
  vistoEm: string | null;
  estado: EstadoProtecao | null;
  regraAtual: Regra | null;
  golpesHoje: number;
};

export type DetalheAcompanhado = Acompanhado & {
  versaoBase: number;
  eventosHoje: Evento[];
  codigoDestravar: string | null;
};

export function configPadrao(regra: Regra): ConfigIdoso {
  return {
    versao: 1,
    regraLigacoes: regra,
    numerosExtras: [],
    funcoes: ['ligar', 'mensagens', 'fotos', 'camera'],
    contatos: [],
  };
}
