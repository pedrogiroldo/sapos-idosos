import { acharContato, corDoContato, inicial } from '../src/contatos';
import { senior } from '../src/temaSenior';

jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));
jest.mock('../modules/protecao-android', () => ({ contatos: jest.fn() }));

const ana = { id: '1', nome: 'Ana', numero: '+5511987654321', relacao: 'Filha' };

describe('contatos', () => {
  it('acha contato em qualquer formato', () => {
    const lista = [ana];
    expect(acharContato(lista, '11987654321')).toBe(ana);
    expect(acharContato(lista, '011987654321')).toBe(ana);
    expect(acharContato(lista, '(11) 98765-4321')).toBe(ana);
    expect(acharContato(lista, '190')).toBeUndefined();
  });

  it('inicial ignora Dr./Dra. e põe em maiúscula', () => {
    expect(inicial('Dra. Helena')).toBe('H');
    expect(inicial('ana')).toBe('A');
  });

  it('cor do contato é estável e vem da paleta', () => {
    const { fnMensagens, fnFotos, fnVideo, fnCamera, fnLigar } = senior.cor;
    expect(corDoContato('c1')).toBe(corDoContato('c1'));
    expect([fnMensagens, fnFotos, fnVideo, fnCamera, fnLigar]).toContain(corDoContato('c1'));
  });
});
