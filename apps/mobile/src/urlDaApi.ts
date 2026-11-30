// Endereço da API sem barra no fim; null quando o app foi montado sem ele.
export const urlDaApi = (): string | null =>
  process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '') || null;
