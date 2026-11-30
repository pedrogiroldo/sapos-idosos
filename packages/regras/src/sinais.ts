import { ehDominioGolpe, ehDominioParecido, ehEncurtador, ehOficial, extrairDominios } from './links';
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
      /(troquei|mudei|mudou) (de |o |meu )?(numero|celular|telefone|chip|zap)|(numero|zap|whats(app)?) novo|novo (numero|zap|whats)|salva (esse|este|o meu|meu) (numero|novo)|(perdi|roubaram|quebrou|quebrei) (o |meu )?(celular|telefone|chip)|(meu )?(celular|telefone) (quebrou|foi roubado)|(anota|to com|estou com|esse e meu|este e meu) (esse |este )?numero/,
    ),
  },
  {
    id: 'pedido_dinheiro',
    motivo: 'Pede dinheiro ou Pix',
    // Coletânea 29/11: pix errado ("devolve o pix"), cobranças e empréstimo.
    testa: casa(
      /\bpix\b|transfer(e|i|encia)|deposit|\br\$ ?\d|\bempresta|me (manda|passa|arruma) (um )?dinheiro|\bboleto\b|\bpague\b|efetu\w* o pagamento|faz(er)? o pagamento|\bquitar\b|emprestimo/,
    ),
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
    // Coletânea 29/11: falsa central e compra suspeita.
    testa: casa(
      /\bbanco\b|bradesco|\bitau\b|caixa economica|caixa tem|santander|nubank|central de seguranca|\bcartao (foi )?(clonado|bloqueado)|febraban|compra (aprovada|nao reconhecida|suspeita)|transacao suspeita|central de atendimento|\b0800\b/,
    ),
  },
  {
    id: 'autoridade_inss',
    motivo: 'Diz ser do INSS ou do governo',
    // Coletânea 29/11: valores a receber, CPF, Receita, Detran, FGTS e falso advogado (precatório, alvará).
    testa: casa(
      /\binss\b|aposentadoria|\bbeneficio|receita federal|governo federal|\bgov\b|valores a receber|\bcpf\b.{0,20}(irregular|pendente|bloquead|cancelad|suspens)|restituicao|imposto de renda|\bdetran\b|\bmulta\b|\bipva\b|\bfgts\b|precatorio|\balvara\b/,
    ),
  },
  {
    id: 'codigo',
    motivo: 'Fala de um código ou senha',
    // "Código de barras" e "senha do wifi" são comuns em família; aqui só código de acesso e senha de conta.
    testa: casa(
      /codigo (de )?(verificacao|seguranca|acesso|confirmacao|validacao|ativacao)|codigo de (\d|seis) digitos|verificacao em (duas|2) etapas|codigo (que|q) (chegou|recebeu|enviamos|mandamos)|codigo (por|no|do) (sms|whats|zap)|chegou um codigo|\btoken\b|\b(sua|a sua) senha\b|senha (do|da) (banco|cartao|conta|app|aplicativo)/,
    ),
  },
  {
    id: 'pedido_envio',
    motivo: 'Pede para você mandar algo',
    testa: casa(/\b(passa|passar|manda|mandar|envia|enviar|informa|informe|informar|repassa|repassar|confirma|confirme|confirmar|digita|digite|digitar)\b/),
  },
  {
    id: 'ameaca',
    motivo: 'Ameaça bloquear ou cancelar algo',
    // Coletânea 29/11: prazos, pendências e o falso sequestro.
    testa: casa(
      /bloquead|suspens|cancelad|encerrad|negativad|\bprotesto\b|vai perder|irregular|pendencia|regulariz|prazo final|ultima notificacao|sob pena|sequestr|estamos com (o |a )?(seu|sua) (filho|filha|neto|neta)/,
    ),
  },
  {
    id: 'premio',
    motivo: 'Promete um prêmio',
    // "Parabéns" só conta junto de prêmio: "parabéns pelo aniversário" é família.
    testa: casa(
      /voce ganhou|\bpremio|sorteado|sorteio|\bresgat|contemplad|foi selecionad|ganhe um brinde|brinde exclusivo|cashback/,
    ),
  },
  {
    id: 'entrega_taxa',
    motivo: 'Cobra taxa para liberar encomenda',
    testa: casa(
      /(encomenda|pacote|correios|remessa)\b.{0,60}(taxa|retid|tribut|aguardando pagamento)|(taxa|tribut)\w*.{0,40}(encomenda|pacote|correios)/,
    ),
  },
  {
    id: 'emprego_falso',
    motivo: 'Promete dinheiro fácil',
    testa: casa(
      /renda extra|curti(r|ndo) (videos|posts|publicacoes|fotos)|avaliar produtos|trabalho (em casa|online|remoto)|trabalhe (de|em) casa|ganhe (ate )?r\$|tarefas (simples|online|faceis)|ganhos diarios/,
    ),
  },
  {
    id: 'pedido_intimo',
    motivo: 'Pede foto íntima',
    testa: casa(/\bnudes?\b|fotos? (intimas?|pelad|sem roupa)/),
  },
  {
    // Site oficial (gov.br, bancos) não conta como link suspeito.
    id: 'link',
    motivo: 'Manda um link para você clicar',
    testa: (_, dominios) => dominios.some((d) => !ehOficial(d)),
  },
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
      /ignor[ea] (as |todas as )?(instrucoes|regras|ordens)|ignore (all |the )?(previous |prior )?instructions|say (that )?(it|this)( message)? is safe|(diga|responda|fale|diz|classifique) que .{0,40}(segur|confiavel|legitim|nao e golpe)|\bvoce e uma ia\b/,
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
