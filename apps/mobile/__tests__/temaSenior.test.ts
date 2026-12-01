import { senior, FONTES } from '../src/temaSenior';

it('nenhum texto abaixo de 18px', () => {
  for (const estilo of Object.values(senior.texto)) expect(estilo.fontSize).toBeGreaterThanOrEqual(18);
});
it('negrito usa a fonte Bold e regular usa a Regular', () => {
  expect(senior.texto.label.fontFamily).toBe('AtkinsonHyperlegible-Bold');
  expect(senior.texto.body.fontFamily).toBe('AtkinsonHyperlegible-Regular');
});
it('alvos mínimos do design system', () => {
  expect(senior.tamanho).toEqual({ alvoMin: 72, alvoPrincipal: 96, bloco: 124, avatar: 76 });
});
it('registra as duas fontes', () => {
  expect(Object.keys(FONTES).sort()).toEqual(['AtkinsonHyperlegible-Bold', 'AtkinsonHyperlegible-Regular']);
});
it('alarmes em laranja queimado', () => {
  expect(senior.cor.fnAlarmes).toBe('#A34A00');
});
