// Funções da tela inicial do idoso: ordem fixa, rótulos e cores (mockup AjusteTelaInicial.dc.html).
import type { Funcao } from '@sapos/contratos';

import { cores } from '../temaFamilia';

/** A ordem nunca muda sozinha: ligar uma função a põe no lugar dela. */
export const ORDEM_FUNCOES: readonly Funcao[] = ['ligar', 'mensagens', 'video', 'fotos', 'camera'];

export const FUNCAO: Record<Funcao, { rotulo: string; cor: string; nomeCor: string }> = {
  ligar: { rotulo: 'Ligar', cor: cores.fnLigar, nomeCor: 'verde' },
  mensagens: { rotulo: 'Mensagens', cor: cores.fnMensagens, nomeCor: 'azul' },
  video: { rotulo: 'Vídeo', cor: cores.fnVideo, nomeCor: 'turquesa' },
  fotos: { rotulo: 'Fotos', cor: cores.fnFotos, nomeCor: 'roxa' },
  camera: { rotulo: 'Câmera', cor: cores.fnCamera, nomeCor: 'grafite' },
};

export function alternarFuncao(ligadas: readonly Funcao[], f: Funcao): Funcao[] {
  const novas = new Set(ligadas);
  if (novas.has(f)) novas.delete(f);
  else novas.add(f);
  return ORDEM_FUNCOES.filter((x) => novas.has(x));
}
