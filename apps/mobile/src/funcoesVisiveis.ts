// "Funções da tela inicial": o responsável escolhe quais botões o idoso vê.
import type { Funcao } from '@sapos/contratos';

import type { Atalho, AtalhoId } from './atalhos';

/** Cada função do lado do responsável é um botão da tela do idoso (os nomes são diferentes). */
export const FUNCAO_ATALHO: Record<Funcao, AtalhoId> = {
  ligar: 'ligar',
  mensagens: 'whatsapp',
  video: 'video',
  fotos: 'galeria',
  camera: 'foto',
};

// O responsável ainda não controla os Alarmes: eles aparecem sempre.
const SEMPRE_VISIVEIS: readonly AtalhoId[] = ['alarmes'];

/**
 * Botões da tela inicial, na ordem da tela. `funcoes` nulo (celular não pareado ou sem
 * configuração da família) mostra todos. Com o bloqueio, o WhatsApp some mesmo ligado.
 */
export function atalhosVisiveis(todos: readonly Atalho[], funcoes: readonly Funcao[] | null, bloqueado: boolean): Atalho[] {
  const ligados = funcoes ? new Set<AtalhoId>([...funcoes.map((f) => FUNCAO_ATALHO[f]), ...SEMPRE_VISIVEIS]) : null;
  return todos.filter((a) => (!ligados || ligados.has(a.id)) && !(bloqueado && a.id === 'whatsapp'));
}
