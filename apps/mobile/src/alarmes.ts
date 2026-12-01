import type { Alarme } from '../modules/protecao-android/src/ProtecaoAndroid.types';

export const MAX_ALARMES = 4;

export type Periodo = 'da madrugada' | 'da manhã' | 'da tarde' | 'da noite';

export const NOMES_DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

export function periodo(hora: number): Periodo {
  if (hora < 5) return 'da madrugada';
  if (hora < 12) return 'da manhã';
  if (hora < 18) return 'da tarde';
  return 'da noite';
}

/** Hora no formato de 12 h, sem o período: "7:00", "12:30", "8:05". */
export function horaTexto(hora: number, minuto: number): string {
  const h12 = hora % 12 === 0 ? 12 : hora % 12;
  return `${h12}:${String(minuto).padStart(2, '0')}`;
}

function listaDeDias(dias: number[]): string {
  const nomes = [...dias].sort((a, b) => a - b).map((d, i) => (i === 0 ? NOMES_DIAS[d] : NOMES_DIAS[d].toLowerCase()));
  if (nomes.length <= 1) return nomes.join('');
  return `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
}

export function textoRepeticao(a: Alarme): string {
  switch (a.repetir) {
    case 'todoDia':
      return 'Todo dia';
    case 'semana':
      return 'Segunda a sexta';
    case 'umaVez':
      return 'Só uma vez';
    case 'dias':
      return listaDeDias(a.dias);
  }
}

function aceitaDia(a: Alarme, diaDaSemana: number): boolean {
  switch (a.repetir) {
    case 'todoDia':
    case 'umaVez':
      return true;
    case 'semana':
      return diaDaSemana >= 1 && diaDaSemana <= 5;
    case 'dias':
      return a.dias.includes(diaDaSemana);
  }
}

/** Próxima vez que o alarme toca, estritamente depois de `agora`. `null` se desligado. */
export function proximoDisparo(a: Alarme, agora: Date): Date | null {
  if (!a.ligado) return null;
  for (let i = 0; i <= 7; i++) {
    const d = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + i, a.hora, a.minuto);
    if (d > agora && aceitaDia(a, d.getDay())) return d;
  }
  return null;
}

const mesmoDia = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** "Hoje às 7:00 da manhã", "Amanhã às …" ou "Quarta às …", para o alarme que toca primeiro. */
export function textoProximo(lista: Alarme[], agora: Date): string | null {
  let primeiro: Date | null = null;
  for (const a of lista) {
    const d = proximoDisparo(a, agora);
    if (d && (!primeiro || d < primeiro)) primeiro = d;
  }
  if (!primeiro) return null;
  const amanha = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + 1);
  const dia = mesmoDia(primeiro, agora) ? 'Hoje' : mesmoDia(primeiro, amanha) ? 'Amanhã' : NOMES_DIAS[primeiro.getDay()];
  const h = primeiro.getHours();
  return `${dia} às ${horaTexto(h, primeiro.getMinutes())} ${periodo(h)}`;
}

export function novoId(lista: Alarme[]): string {
  const maior = lista.reduce((m, a) => Math.max(m, Number(a.id.replace(/\D/g, '')) || 0), 0);
  return `a${maior + 1}`;
}
