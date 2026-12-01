import { DOMINIOS_GOLPE, DOMINIOS_OFICIAIS, ENCURTADORES, MARCAS } from './dados/dominios';

// Com http(s):// ou www., qualquer terminação vale. Sem isso, só terminações comuns: "mae.tudo"
// (ponto sem espaço, comum ao digitar) não é link.
const TERMINACOES = 'com|net|org|br|io|ly|me|app|xyz|info|top|site|online|link|click|dev|at|gd|ai|co|shop|live|store|vip|biz|cc|tk|ml';
const DOMINIO = new RegExp(
  `(?<![@\\w.-])(?:(?:https?:\\/\\/)(?:www\\.)?((?:[a-z0-9-]+\\.)+[a-z]{2,})|www\\.((?:[a-z0-9-]+\\.)+[a-z]{2,})|((?:[a-z0-9-]+\\.)+(?:${TERMINACOES})))(?![\\w-])`,
  'g',
);
const IP = /https?:\/\/(\d{1,3}(?:\.\d{1,3}){3})/g;

export function extrairDominios(texto: string): string[] {
  const minusculo = texto.toLowerCase();
  const achados = [...minusculo.matchAll(IP)].map((m) => m[1]);
  // IPs não casam com DOMINIO: a terminação de um domínio exige letras.
  for (const m of minusculo.matchAll(DOMINIO)) achados.push(m[1] ?? m[2] ?? m[3]);
  return [...new Set(achados)];
}

const ehOuTermina = (dominio: string, base: string) => dominio === base || dominio.endsWith(`.${base}`);

export const ehEncurtador = (dominio: string) => ENCURTADORES.some((e) => ehOuTermina(dominio, e));
export const ehDominioGolpe = (dominio: string) => DOMINIOS_GOLPE.some((g) => ehOuTermina(dominio, g));
export const ehOficial = (dominio: string) => DOMINIOS_OFICIAIS.some((o) => ehOuTermina(dominio, o));

function distancia(a: string, b: string): number {
  const linha = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = linha[0];
    linha[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const acima = linha[j];
      linha[j] = Math.min(linha[j] + 1, linha[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = acima;
    }
  }
  return linha[b.length];
}

// Domínio que imita um banco ou órgão: usa o nome (ou quase o nome) sem ser o
// site oficial, usa punycode (letras disfarçadas) ou é um IP.
export function ehDominioParecido(dominio: string): boolean {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(dominio)) return true;
  if (dominio.includes('xn--')) return true;
  if (ehOficial(dominio)) return false;
  return dominio.split(/[.-]/).some((parte) =>
    MARCAS.some((marca) => parte === marca || (marca.length >= 5 && distancia(parte, marca) === 1)),
  );
}
