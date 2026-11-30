import {
  comoResultado,
  FRASE_SEM_CERTEZA,
  LIMITE_TEXTO,
  mascarar,
  resultadoVerificacaoSchema,
  verificarDeterministico,
  type ResultadoVerificacao,
} from '@sapos/regras';

export const SEM_CERTEZA: ResultadoVerificacao = {
  veredito: 'sem_certeza',
  frase: FRASE_SEM_CERTEZA,
  motivos: [],
  origem: 'regras',
};

type Opcoes = { fetch?: typeof fetch; tempoMaximoMs?: number };

// Regras no aparelho primeiro; a API (IA) só na dúvida. Nunca rejeita: qualquer
// falha vira "Não deu para ter certeza".
export async function verificar(texto: string, opcoes: Opcoes = {}): Promise<ResultadoVerificacao> {
  const { fetch: buscar = fetch, tempoMaximoMs = 15000 } = opcoes;
  const mascarado = mascarar(texto);
  const regras = verificarDeterministico(mascarado);
  if (regras.veredito === 'golpe') return comoResultado(regras);

  const url = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '');
  if (!url || mascarado.length > LIMITE_TEXTO) return SEM_CERTEZA;

  const controle = new AbortController();
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const esgotou = new Promise<never>((_, rejeitar) => {
    relogio = setTimeout(() => {
      controle.abort();
      rejeitar(new Error('tempo esgotado'));
    }, tempoMaximoMs);
  });
  try {
    const resposta = await Promise.race([
      buscar(`${url}/verificacoes`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ texto: mascarado }),
        signal: controle.signal,
      }),
      esgotou,
    ]);
    if (!resposta.ok) return SEM_CERTEZA;
    const corpo = resultadoVerificacaoSchema.safeParse(await Promise.race([resposta.json(), esgotou]));
    return corpo.success ? corpo.data : SEM_CERTEZA;
  } catch {
    return SEM_CERTEZA;
  } finally {
    clearTimeout(relogio);
  }
}
