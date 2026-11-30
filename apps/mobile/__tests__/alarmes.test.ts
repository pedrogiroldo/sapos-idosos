import type { Alarme } from '../modules/protecao-android/src/ProtecaoAndroid.types';
import {
  MAX_ALARMES,
  horaTexto,
  novoId,
  periodo,
  proximoDisparo,
  textoProximo,
  textoRepeticao,
} from '../src/alarmes';

// 29/11/2026 é domingo.
const agora = new Date(2026, 10, 29, 8, 0);

const alarme = (parcial: Partial<Alarme> = {}): Alarme => ({
  id: 'a1',
  hora: 7,
  minuto: 0,
  repetir: 'todoDia',
  dias: [],
  ligado: true,
  ...parcial,
});

describe('alarmes', () => {
  it('no máximo 4 alarmes', () => expect(MAX_ALARMES).toBe(4));

  it.each([
    [0, 'da madrugada'],
    [4, 'da madrugada'],
    [5, 'da manhã'],
    [11, 'da manhã'],
    [12, 'da tarde'],
    [17, 'da tarde'],
    [18, 'da noite'],
    [23, 'da noite'],
  ])('período da hora %p', (hora, esperado) => expect(periodo(hora)).toBe(esperado));

  it('hora em 12 h', () => {
    expect(horaTexto(0, 0)).toBe('12:00');
    expect(horaTexto(12, 30)).toBe('12:30');
    expect(horaTexto(20, 5)).toBe('8:05');
    expect(horaTexto(7, 0)).toBe('7:00');
  });

  it('texto da repetição', () => {
    expect(textoRepeticao(alarme())).toBe('Todo dia');
    expect(textoRepeticao(alarme({ repetir: 'semana' }))).toBe('Segunda a sexta');
    expect(textoRepeticao(alarme({ repetir: 'umaVez' }))).toBe('Só uma vez');
    expect(textoRepeticao(alarme({ repetir: 'dias', dias: [1, 3, 5] }))).toBe('Segunda, quarta e sexta');
    expect(textoRepeticao(alarme({ repetir: 'dias', dias: [0] }))).toBe('Domingo');
  });

  it('todo dia já passado vai para amanhã', () => {
    expect(proximoDisparo(alarme(), agora)).toEqual(new Date(2026, 10, 30, 7, 0));
  });

  it('todo dia ainda hoje', () => {
    expect(proximoDisparo(alarme({ hora: 9 }), agora)).toEqual(new Date(2026, 10, 29, 9, 0));
  });

  it('mesma hora e minuto de agora conta como passado', () => {
    expect(proximoDisparo(alarme({ hora: 8 }), agora)).toEqual(new Date(2026, 10, 30, 8, 0));
  });

  it('segunda a sexta pula o fim de semana', () => {
    const sexta = new Date(2026, 10, 27, 23, 0);
    expect(proximoDisparo(alarme({ repetir: 'semana' }), sexta)).toEqual(new Date(2026, 10, 30, 7, 0));
  });

  it('só uma vez já passada vai para amanhã', () => {
    expect(proximoDisparo(alarme({ repetir: 'umaVez' }), agora)).toEqual(new Date(2026, 10, 30, 7, 0));
  });

  it('dias escolhidos', () => {
    expect(proximoDisparo(alarme({ repetir: 'dias', dias: [3] }), agora)).toEqual(
      new Date(2026, 11, 2, 7, 0),
    );
  });

  it('desligado não tem próximo', () => {
    expect(proximoDisparo(alarme({ ligado: false }), agora)).toBeNull();
  });

  it('texto do próximo', () => {
    expect(textoProximo([alarme()], agora)).toBe('Amanhã às 7:00 da manhã');
    expect(textoProximo([alarme({ hora: 9 })], agora)).toBe('Hoje às 9:00 da manhã');
    expect(textoProximo([alarme({ repetir: 'dias', dias: [3] })], agora)).toBe('Quarta às 7:00 da manhã');
    expect(textoProximo([alarme({ hora: 9 }), alarme({ id: 'a2', hora: 8, minuto: 30 })], agora)).toBe(
      'Hoje às 8:30 da manhã',
    );
    expect(textoProximo([], agora)).toBeNull();
    expect(textoProximo([alarme({ ligado: false })], agora)).toBeNull();
  });

  it('novoId não repete', () => {
    const id = novoId([alarme({ id: 'a1' }), alarme({ id: 'a3' })]);
    expect(['a1', 'a3']).not.toContain(id);
    expect(novoId([])).toBe('a1');
  });
});
