import { MotorRegras } from './motor-regras.js';

describe('MotorRegras', () => {
  const motor = new MotorRegras();

  it.each([
    'sou do banco, preciso que ela confirme um código',
    'faça um pix agora',
    'aqui é da central de segurança, me passe a senha do cartão',
    'oi mãe, troquei de número, preciso que faça um pix pra mim',
  ])('golpe: %s', async (texto) => {
    const r = await motor.verificar(texto);
    expect(r.veredito).toBe('golpe');
    expect(r.motivos.length).toBeGreaterThan(0);
  });

  it.each([
    'sou a Ana da clínica confirmando a consulta de amanhã',
    'alô? quem é?',
    '',
    'sou do banco e queria falar com a dona Maria',
  ])('sem certeza: %s', async (texto) => {
    const r = await motor.verificar(texto);
    expect(r.veredito).toBe('sem_certeza');
  });

  it('nunca devolve parece_seguro', async () => {
    for (const t of [
      'oi',
      'sou a Ana da clínica',
      'faça um pix',
      'sou do INSS, confirme seu cpf',
    ]) {
      expect((await motor.verificar(t)).veredito).not.toBe('parece_seguro');
    }
  });
});
