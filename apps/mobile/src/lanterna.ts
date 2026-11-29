import { useEffect, useState } from 'react';

import { definirLanterna, lanternaDisponivel } from '../modules/protecao-android';

// Estado no módulo: a lanterna é do aparelho, não de uma tela.
let acesa = false;
const ouvintes = new Set<(acesa: boolean) => void>();

function ler(): boolean {
  try {
    return lanternaDisponivel();
  } catch {
    // O módulo nativo pode lançar em alguns aparelhos: sem lanterna.
    return false;
  }
}

function alternar() {
  let ok = false;
  try {
    ok = definirLanterna(!acesa);
  } catch {
    ok = false;
  }
  if (!ok) return; // falhou: o estado não muda
  acesa = !acesa;
  ouvintes.forEach((f) => f(acesa));
}

export function useLanterna(): { disponivel: boolean; acesa: boolean; alternar(): void } {
  const [disponivel] = useState(ler);
  const [valor, setValor] = useState(acesa);
  useEffect(() => {
    setValor(acesa);
    ouvintes.add(setValor);
    return () => {
      ouvintes.delete(setValor);
    };
  }, []);
  return { disponivel, acesa: valor, alternar };
}

/** Só para testes. */
export function reiniciarLanterna() {
  acesa = false;
  ouvintes.clear();
}
