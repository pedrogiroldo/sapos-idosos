import { redirectSystemPath } from '../app/+native-intent';

describe('+native-intent (DIAL com tel:)', () => {
  it.each([
    ['tel:11987654321', '/discar?numero=11987654321'],
    ['tel:+5511987654321', '/discar?numero=%2B5511987654321'],
    ['tel:*144%23', '/discar?numero=*144%23'],
    ['tel:%2B55119', '/discar?numero=%2B55119'],
    ['tel:(11) 9876', '/discar?numero=119876'],
  ])('%s vira o teclado preenchido', (path, destino) => {
    expect(redirectSystemPath({ path, initial: true })).toBe(destino);
  });

  it('tel: sem número abre o teclado vazio', () => {
    expect(redirectSystemPath({ path: 'tel:', initial: true })).toBe('/discar');
  });

  it('outros caminhos seguem como vieram', () => {
    expect(redirectSystemPath({ path: '/contatos', initial: false })).toBe('/contatos');
    expect(redirectSystemPath({ path: 'saposidosos://discar?numero=1', initial: true })).toBe(
      'saposidosos://discar?numero=1',
    );
  });
});
