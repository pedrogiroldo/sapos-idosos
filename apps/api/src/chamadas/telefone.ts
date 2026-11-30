// Normaliza um telefone brasileiro para E.164 (+55DDNNNNNNNNN). Devolve null se não parecer um.
export function normalizarTelefone(entrada: string): string | null {
  let digitos = entrada.replace(/\D/g, '');
  if (digitos.length === 12 || digitos.length === 13) {
    if (!digitos.startsWith('55')) return null;
    digitos = digitos.slice(2);
  }
  if (digitos.length !== 10 && digitos.length !== 11) return null;
  if (digitos.startsWith('0')) return null;
  return `+55${digitos}`;
}

// Chave de comparação de um telefone brasileiro: DDD + número sem o 9 extra do celular (10 dígitos).
// Aceita com/sem +55, com/sem o 0 + operadora da discagem; null se não parecer brasileiro.
function chaveTelefone(entrada: string | null | undefined): string | null {
  if (!entrada) return null;
  let d = entrada.replace(/\D/g, '');
  if (entrada.trimStart().startsWith('+') && !d.startsWith('55')) return null;
  if (d.startsWith('0')) {
    d = d.slice(1);
    // 0 + operadora (2 dígitos) + [55] + DDD + número.
    if (d.length === 12 || d.length === 13 || d.length === 14 || d.length === 15) d = d.slice(2);
  }
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2);
  if (d.length === 11 && d[2] === '9') d = d.slice(0, 2) + d.slice(3);
  if (d.length !== 10 || d.startsWith('0')) return null;
  return d;
}

// O mesmo telefone escrito de jeitos diferentes (o From da operadora e a config do idoso).
export function mesmoTelefone(a: string | null | undefined, b: string | null | undefined): boolean {
  const ca = chaveTelefone(a);
  return ca !== null && ca === chaveTelefone(b);
}
