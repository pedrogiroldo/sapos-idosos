/**
 * Todo link que chega de fora do app passa por aqui.
 *
 * - O Android abre o app com `DIAL` e o dado `tel:NUMERO`. O expo-router recebe isso como
 *   `tel:NUMERO`, que não é rota; aqui vira o teclado já preenchido.
 * - Os links `saposidosos://...` só abrem as telas que as notificações, os alarmes e a vigia usam.
 *   Qualquer outro (ex.: `saposidosos://demo`, `saposidosos://modo`) cai no início: senão um link
 *   de fora abriria telas que pulam o código do responsável.
 */

// Telas que o código nativo abre (veja os `saposidosos://` em modules/protecao-android) e o discador.
const PERMITIDAS = new Set([
  '',
  'inicio',
  'veredito',
  'parte-fechada',
  'bloqueio',
  'alarme-tocando',
  'alarmes',
  'alerta-ligacao',
  'ligar',
  'discar',
]);

// `exp+app-familia` é o esquema do cliente de desenvolvimento; o resto é o esquema do app.
const ESQUEMAS = /^(saposidosos|exp\+app-familia):\/\//i;

function paraDiscar(path: string): string {
  let bruto = path.slice(4).split(';')[0];
  try {
    bruto = decodeURIComponent(bruto);
  } catch {
    // mantém o texto como veio
  }
  const numero = bruto.replace(/[^\d*#+]/g, '');
  return numero ? `/discar?numero=${encodeURIComponent(numero).replace(/%2A/g, '*')}` : '/discar';
}

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  if (/^tel:/i.test(path)) return paraDiscar(path);

  let resto: string;
  if (ESQUEMAS.test(path)) resto = path.replace(ESQUEMAS, '');
  else if (path.startsWith('/')) resto = path;
  else return '/';

  const corte = resto.search(/[?#]/);
  const caminho = corte === -1 ? resto : resto.slice(0, corte);
  const consulta = corte === -1 ? '' : resto.slice(corte).split('#')[0];
  const rota = caminho.replace(/^\/+|\/+$/g, '');

  if (!PERMITIDAS.has(rota)) return '/';
  return rota ? `/${rota}${consulta}` : '/';
}
