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

export function useRecomecar(): (destino: Recomeco) => void {
  const navegacao = useNavigationContainerRef();
  return (destino) => navegacao.reset({ index: 0, routes: [ROTA[destino]] } as never);
}
