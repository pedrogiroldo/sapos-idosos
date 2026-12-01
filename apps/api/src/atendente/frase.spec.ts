import { limparFrase } from './frase.js';

describe('limparFrase', () => {
  it('mantém uma frase boa', () => {
    expect(limparFrase('Ana, da clínica, quer confirmar sua consulta.')).toBe(
      'Ana, da clínica, quer confirmar sua consulta.',
    );
  });

  it('mascara CPF', () => {
    const r = limparFrase('CPF 123.456.789-09 da Maria');
    expect(r).toContain('***');
    expect(r).not.toContain('123');
  });

  it('mascara telefone', () => {
    const r = limparFrase('Ligou o +55 11 90000-0001 pedindo ajuda');
    expect(r).toContain('***');
    expect(r).not.toContain('90000');
  });

  it('descarta jargão', () => {
    expect(limparFrase('É spam')).toBeNull();
    expect(limparFrase('É FRAUDE não')).toBeNull();
    expect(limparFrase('Parece phishing')).toBeNull();
  });

  it('nunca diz que é seguro', () => {
    expect(limparFrase('É seguro atender.')).toBeNull();
    expect(limparFrase('Essa ligação é segura')).toBeNull();
    expect(limparFrase('Está totalmente seguro')).toBeNull();
  });

  it('aceita palavras que só parecem com seguro', () => {
    for (const f of [
      'Carlos, da seguradora, quer falar do seguro do carro.',
      'Alguém, da central de segurança, quer falar com você.',
    ]) {
      expect(limparFrase(f)).toBe(f);
    }
  });

  it('corta em 90 caracteres e termina com ponto', () => {
    const r = limparFrase('palavra '.repeat(25))!;
    expect(r.length).toBeLessThanOrEqual(90);
    expect(r.endsWith('.')).toBe(true);
    expect(limparFrase('x'.repeat(200))!.length).toBeLessThanOrEqual(90);
  });

  it('não-string ou vazia vira null', () => {
    expect(limparFrase(42)).toBeNull();
    expect(limparFrase('')).toBeNull();
    expect(limparFrase('   ')).toBeNull();
  });
});
