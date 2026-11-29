import { DOMINIOS_GOLPE, extrairDominios, extrairSinais } from '..';

const ids = (texto: string) => extrairSinais(texto).map((s) => s.id);

describe('extrairDominios', () => {
  test('acha domínios com e sem protocolo, em minúsculas', () => {
    expect(extrairDominios('veja https://bit.ly/x e www.Exemplo.com.br/a')).toEqual(['bit.ly', 'exemplo.com.br']);
  });

  test('ignora valores e datas', () => {
    expect(extrairDominios('R$ 1.800,00 até 12.12.2026')).toEqual([]);
  });
});

describe('sinais de link', () => {
  test('qualquer link dá "link"', () => {
    expect(ids('olha isso www.exemplo.com.br')).toContain('link');
  });

  test('encurtador', () => {
    expect(ids('clique em bit.ly/abc')).toContain('encurtador');
  });

  test('domínio da lista de golpe', () => {
    expect(ids(`acesse ${DOMINIOS_GOLPE[0]}/resgate`)).toContain('dominio_golpe');
  });

  test('domínio parecido com banco', () => {
    expect(ids('atualize em bradesc0-seguro.com')).toContain('dominio_parecido');
  });

  test('domínio legítimo do banco não é parecido', () => {
    expect(ids('acesse bradesco.com.br')).not.toContain('dominio_parecido');
  });

  test('punycode e IP são suspeitos', () => {
    expect(ids('entre em xn--caix-tqa.com')).toContain('dominio_parecido');
    expect(ids('pague em http://192.168.0.10/pix')).toContain('dominio_parecido');
  });
});
