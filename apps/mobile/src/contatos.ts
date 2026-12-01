import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { contatos, type Contato } from '../modules/protecao-android';
import { assinarConfig } from './avisoConfig';
import { normalizarNumero } from './textos';
import { senior } from './temaSenior';

// Contatos de exemplo do painel de demo.
export const CONTATOS_DEMO: Contato[] = [
  { id: 'demo-1', nome: 'Ana', numero: '+5511987654321', relacao: 'Filha' },
  { id: 'demo-2', nome: 'Carlos', numero: '+5511912345678', relacao: 'Filho' },
  { id: 'demo-3', nome: 'Dra. Helena', numero: '+5511900000021', relacao: 'Médica' },
  { id: 'demo-4', nome: 'Rosa', numero: '+5511900000022', relacao: 'Vizinha' },
  { id: 'demo-5', nome: 'Pedro', numero: '+5511900000023', relacao: 'Neto' },
];

function ler(): Contato[] {
  try {
    return contatos();
  } catch {
    return [];
  }
}

// Lê os contatos ao montar, sempre que a tela volta ao foco e quando chega uma configuração nova
// da família (a sincronização grava os contatos antes de avisar).
export function useContatos(): Contato[] {
  const [lista, setLista] = useState<Contato[]>(ler);
  useFocusEffect(
    useCallback(() => {
      setLista(ler());
    }, []),
  );
  useEffect(() => assinarConfig(() => setLista(ler())), []);
  return lista;
}

export function acharContato(lista: Contato[], bruto: string): Contato | undefined {
  const alvo = normalizarNumero(bruto);
  if (!alvo) return undefined;
  return lista.find((c) => normalizarNumero(c.numero) === alvo);
}

export function inicial(nome: string): string {
  const limpo = nome.replace(/^\s*dra?\.?\s+/i, '').trim() || nome.trim();
  return limpo.charAt(0).toUpperCase();
}

const CORES = [
  senior.cor.fnMensagens,
  senior.cor.fnFotos,
  senior.cor.fnVideo,
  senior.cor.fnCamera,
  senior.cor.fnLigar,
];

// Cor estável por contato, a partir de um hash simples do id.
export function corDoContato(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return CORES[h % CORES.length];
}
