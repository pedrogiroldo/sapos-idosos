import type { Alarme } from '../modules/protecao-android';

// Alarme sendo criado ou editado entre "que horas?" (6b) e "quando?" (6c). Vale enquanto o app está aberto.
const NOVO: Alarme = { id: '', hora: 7, minuto: 0, repetir: 'todoDia', dias: [], ligado: true };
let atual: Alarme = { ...NOVO };

export const rascunhoAlarme = {
  /** Sem argumento: alarme novo às 7:00, todo dia. Com alarme: edição dele. */
  comecar(alarme?: Alarme) {
    atual = alarme ? { ...alarme, dias: [...alarme.dias] } : { ...NOVO, dias: [] };
  },
  atual(): Alarme {
    return atual;
  },
  mudar(parcial: Partial<Alarme>) {
    atual = { ...atual, ...parcial };
  },
};
