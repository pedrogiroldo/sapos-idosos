import { mascarar } from '..';

describe('mascarar', () => {
  test('mascara CPF com e sem pontuação', () => {
    const comPontos = mascarar('meu cpf 123.456.789-09');
    expect(comPontos).toContain('***');
    expect(comPontos).not.toContain('123.456.789-09');

    const semPontos = mascarar('cpf 12345678909 ok');
    expect(semPontos).toContain('***');
    expect(semPontos).not.toContain('12345678909');
  });

  test.each(['+55 11 98765-4321', '(11) 98765-4321', '11987654321', '+5511987654321', '(11) 3456-7890'])(
    'mascara telefone %s',
    (telefone) => {
      expect(mascarar(`me liga no ${telefone} agora`)).toBe('me liga no *** agora');
    },
  );

  test.each(['98765-4321', '987654321', '3456-7890'])('mascara telefone sem DDD %s', (telefone) => {
    expect(mascarar(`me liga no ${telefone} agora`)).toBe('me liga no *** agora');
  });

  test('não confunde CEP, 0800 e valores grandes com telefone', () => {
    const texto = 'CEP 01310-100, ligue 0800 123 4567, total R$ 1.234.567,89';
    expect(mascarar(texto)).toBe(texto);
  });

  test('mascara e-mail', () => {
    expect(mascarar('manda para ana.souza@exemplo.com.br hoje')).toBe('manda para *** hoje');
  });

  test('mascara cartão só se passar no Luhn', () => {
    expect(mascarar('cartão 4111 1111 1111 1111 fim')).toBe('cartão *** fim');
    expect(mascarar('cartão 4111111111111111 fim')).toBe('cartão *** fim');
    // 1234 5678 9012 3456 falha no Luhn: não é cartão.
    expect(mascarar('pedido 1234 5678 9012 3456')).toContain('1234 5678 9012 3456');
  });

  test('não mexe em dinheiro e datas', () => {
    const texto = 'Pix de R$ 1.800,00 até 12/12/2026, ou R$ 1.800 amanhã';
    expect(mascarar(texto)).toBe(texto);
  });

  test('não mascara links', () => {
    expect(mascarar('acesse bit.ly/abc123')).toBe('acesse bit.ly/abc123');
    expect(mascarar('veja https://exemplo.com.br/pagina?id=2026')).toBe(
      'veja https://exemplo.com.br/pagina?id=2026',
    );
  });
});
