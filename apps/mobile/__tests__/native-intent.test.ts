import { redirectSystemPath } from '../app/+native-intent';

describe('+native-intent (DIAL com tel:)', () => {
  it.each([
    ['tel:11987654321', '/discar?numero=11987654321'],
    ['tel:+5511987654321', '/discar?numero=%2B5511987654321'],
    ['tel:*144%23', '/discar?numero=*144%23'],
    ['tel:%2B55119', '/discar?numero=%2B55119'],
    ['tel:(11) 9876', '/discar?numero=119876'],
    ['TEL:119', '/discar?numero=119'],
  ])('%s vira o teclado preenchido', (path, destino) => {
    expect(redirectSystemPath({ path, initial: true })).toBe(destino);
  });

  it('tel: sem número abre o teclado vazio', () => {
    expect(redirectSystemPath({ path: 'tel:', initial: true })).toBe('/discar');
  });
});

describe('+native-intent (links do próprio app)', () => {
  // Os links que o código nativo (notificações, alarmes, vigia) e o app abrem.
  it.each([
    ['saposidosos://', '/'],
    ['saposidosos:///', '/'],
    ['saposidosos://inicio', '/inicio'],
    ['saposidosos://veredito?r=%7B%22a%22%3A1%7D', '/veredito?r=%7B%22a%22%3A1%7D'],
    ['saposidosos://parte-fechada', '/parte-fechada'],
    ['saposidosos://bloqueio', '/bloqueio'],
    ['saposidosos://alarme-tocando?id=abc', '/alarme-tocando?id=abc'],
    ['saposidosos://alarmes', '/alarmes'],
    [
      'saposidosos://alerta-ligacao?numero=%2B5511987654321&tipo=FALSO_BANCO&evento=1',
      '/alerta-ligacao?numero=%2B5511987654321&tipo=FALSO_BANCO&evento=1',
    ],
    ['saposidosos://ligar?numero=%2B5511987654321', '/ligar?numero=%2B5511987654321'],
    ['saposidosos://discar?numero=1', '/discar?numero=1'],
    ['saposidosos://inicio/', '/inicio'],
    ['/alarmes', '/alarmes'],
    ['exp+app-familia://alarmes', '/alarmes'],
  ])('%s abre %s', (path, destino) => {
    expect(redirectSystemPath({ path, initial: false })).toBe(destino);
  });

  // Telas que pulariam o código do responsável (ou não têm por que abrir de fora) caem no início.
  it.each([
    'saposidosos://demo',
    'saposidosos://modo',
    'saposidosos://celular-liberado',
    'saposidosos://codigo-responsavel',
    'saposidosos://familia',
    'saposidosos://familia/abc',
    'saposidosos://parear',
    'saposidosos://primeira-execucao',
    'saposidosos://inicio/../demo',
    'saposidosos://DEMO',
    '/demo',
    '/modo?x=1',
    'exp+app-familia://demo',
    'https://exemplo.com/demo',
    'qualquer-coisa',
  ])('%s cai no início', (path) => {
    expect(redirectSystemPath({ path, initial: true })).toBe('/');
  });
});
