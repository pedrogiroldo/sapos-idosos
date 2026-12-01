// Aviso de "chegou configuração nova da família", sem depender do armazenamento: quem só quer
// reler a própria lista (tela inicial, contatos) assina aqui.
import type { ConfigIdoso } from '@sapos/contratos';

type Ouvinte = (config: ConfigIdoso) => void;
const ouvintes = new Set<Ouvinte>();

export function assinarConfig(ouvinte: Ouvinte): () => void {
  ouvintes.add(ouvinte);
  return () => {
    ouvintes.delete(ouvinte);
  };
}

export function avisarConfig(config: ConfigIdoso): void {
  ouvintes.forEach((ouvinte) => ouvinte(config));
}
