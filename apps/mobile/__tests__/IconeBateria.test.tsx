import { render, screen } from '@testing-library/react-native';

import { IconeBateria, larguraMiolo } from '../src/componentes/IconeBateria';

describe('IconeBateria', () => {
  it('miolo proporcional à porcentagem', () => {
    expect(larguraMiolo(0)).toBe(0);
    expect(larguraMiolo(15)).toBe(2.85);
    expect(larguraMiolo(64)).toBe(12.16);
    expect(larguraMiolo(100)).toBe(19);
    expect(larguraMiolo(null)).toBe(0);
    expect(larguraMiolo(130)).toBe(19);
    expect(larguraMiolo(-5)).toBe(0);
  });

  it('raio só aparece carregando', async () => {
    await render(<IconeBateria porcentagem={60} carregando cor="#1A1A1A" corRaio="#FFFFFF" />);
    expect(screen.queryByTestId('raio-bateria')).toBeTruthy();
  });

  it('sem cabo não tem raio', async () => {
    await render(<IconeBateria porcentagem={60} carregando={false} cor="#1A1A1A" corRaio="#FFFFFF" />);
    expect(screen.queryByTestId('raio-bateria')).toBeNull();
  });
});
