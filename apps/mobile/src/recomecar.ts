// Trocar de modo começa uma navegação nova. Com router.replace, a tela do modo anterior ficava
// embaixo na pilha e o "Voltar" chegava nela (ex.: a tela inicial do idoso aparecia ao voltar do
// detalhe de quem o responsável acompanha).
import { useNavigationContainerRef } from 'expo-router';

export type Recomeco = 'modo' | 'familia' | 'parear-idoso';

const ROTA = {
  modo: { name: 'modo' },
  // O painel manda direto para o código quando ainda não há ninguém acompanhado.
  familia: { name: 'familia' },
  'parear-idoso': { name: 'parear', params: { primeira: '1' } },
} as const;

type Estado = { key: string; index: number; routeNames?: string[]; routes: { state?: Estado }[] };

/** A pilha que tem as telas do app. A raiz do expo-router só conhece __root; o app fica dentro. */
function pilhaDoApp(estado: Estado | undefined): Estado | undefined {
  for (let atual = estado; atual; atual = atual.routes[atual.index]?.state) {
    if (atual.routeNames?.includes('modo')) return atual;
  }
  return undefined;
}

export function useRecomecar(): (destino: Recomeco) => void {
  const navegacao = useNavigationContainerRef();
  return (destino) => {
    const pilha = pilhaDoApp(navegacao.getRootState() as unknown as Estado);
    if (!pilha) return;
    // O expo-router 58 ignora RESET parcial: vai o estado completo da pilha (key, routeNames,
    // routeKeySeq, stale: false), endereçado a ela. As rotas sem key ganham uma ao aplicar.
    navegacao.dispatch({
      type: 'RESET',
      payload: { ...pilha, stale: false, index: 0, routes: [ROTA[destino]] },
      target: pilha.key,
    } as never);
  };
}
