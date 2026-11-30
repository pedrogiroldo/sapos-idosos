/**
 * O Android abre o app com `DIAL` e o dado `tel:NUMERO`. O expo-router recebe isso como
 * `tel:NUMERO`, que não é rota; aqui vira o teclado já preenchido.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  if (!/^tel:/i.test(path)) return path;
  let bruto = path.slice(4).split(';')[0];
  try {
    bruto = decodeURIComponent(bruto);
  } catch {
    // mantém o texto como veio
  }
  const numero = bruto.replace(/[^\d*#+]/g, '');
  return numero ? `/discar?numero=${encodeURIComponent(numero).replace(/%2A/g, '*')}` : '/discar';
}
