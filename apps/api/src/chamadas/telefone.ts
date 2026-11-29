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
