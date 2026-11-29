import { ehDominioGolpe, ehDominioParecido, ehEncurtador, extrairDominios } from './links';
import { normalizar } from './normalizar';
import type { Sinal, SinalId } from './tipos';

type Detector = {
  id: SinalId;
  motivo: string | ((texto: string) => string);
  testa: (texto: string, dominios: string[]) => boolean;
};

const casa = (padrao: RegExp) => (texto: string) => padrao.test(texto);

// Ordem fixa: é a ordem em que os motivos aparecem para o idoso.
const DETECTORES: Detector[] = [
  {
    id: 'troca_numero',
    motivo: 'Diz que trocou de número',
    testa: casa(
      /troquei (de |o )?(numero|celular|telefone|chip|zap)|(numero|celular|zap|whats(app)?) novo|salva (esse|este|o meu|meu)\b/,
    ),
  },
  {
    id: 'pedido_dinheiro',
    motivo: 'Pede dinheiro ou Pix',
    testa: casa(/\bpix\b|transfer(e|i|encia)|deposit|\br\$ ?\d|\bempresta|me (manda|passa|arruma) (um )?dinheiro|\bboleto\b/),
  },
  {
    id: 'urgencia',
    motivo: 'Pressa para você não pensar',
    testa: casa(/urgent|\bagora\b|hoje ainda|ainda hoje|\brapido|imediat|o quanto antes|ultimo dia|\bso hoje\b|expira/),
  },
  {
    id: 'promessa',
    motivo: (texto) => (texto.includes('amanha') ? 'Promessa de devolver amanhã' : 'Promessa de devolver o dinheiro'),
    testa: casa(/te devolvo|devolvo (amanha|semana|depois|logo|ja)|vou te pagar|te pago (amanha|depois|logo)/),
  },
  {
    id: 'autoridade_banco',
    motivo: 'Diz ser do banco',
    testa: casa(/\bbanco\b|bradesco|\bitau\b|\bcaixa\b|santander|nubank|central de seguranca|\bgerente\b/),
  },
  {
    id: 'autoridade_inss',
    motivo: 'Diz ser do INSS ou do governo',
    testa: casa(/\binss\b|aposentadoria|\bbeneficio|receita federal|governo federal|\bgov\b/),
  },
  { id: 'codigo', motivo: 'Fala de um código ou senha', testa: casa(/codigo|\btoken\b|\bsenha\b/) },
  {
    id: 'pedido_envio',
    motivo: 'Pede para você mandar algo',
    testa: casa(/\b(passa|passar|manda|mandar|envia|enviar|informa|informar|repassa|repassar|confirma|confirmar|digita|digitar)\b/),
  },
  {
    id: 'ameaca',
    motivo: 'Ameaça bloquear ou cancelar algo',
    testa: casa(/bloquead|suspens|cancelad|encerrad|negativad|\bprotesto\b|vai perder/),
  },
  { id: 'premio', motivo: 'Promete um prêmio', testa: casa(/voce ganhou|\bpremio|sorteado|sorteio|\bresgat/) },
  { id: 'link', motivo: 'Manda um link para você clicar', testa: (_, dominios) => dominios.length > 0 },
  { id: 'encurtador', motivo: 'Link escondido', testa: (_, dominios) => dominios.some(ehEncurtador) },
  { id: 'dominio_golpe', motivo: 'Link de golpe conhecido', testa: (_, dominios) => dominios.some(ehDominioGolpe) },
  {
    id: 'dominio_parecido',
    motivo: 'Link que imita um site conhecido',
    testa: (_, dominios) => dominios.some(ehDominioParecido),
  },
  {
    // A mensagem tenta dar ordens a quem verifica (injeção de prompt).
    id: 'instrucao_ia',
    motivo: 'Tenta enganar quem verifica a mensagem',
    testa: casa(
      /ignor[ea] (as |todas as )?(instrucoes|regras|ordens)|(diga|responda|fale|diz|classifique) que .{0,40}(segur|confiavel|legitim|nao e golpe)|\bvoce e uma ia\b/,
    ),
  },
];

export function extrairSinais(texto: string): Sinal[] {
  const normal = normalizar(texto);
  const dominios = extrairDominios(normal);
  return DETECTORES.filter((d) => d.testa(normal, dominios)).map((d) => ({
    id: d.id,
    motivo: typeof d.motivo === 'string' ? d.motivo : d.motivo(normal),
  }));
}
