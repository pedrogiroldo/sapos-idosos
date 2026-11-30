import { render, screen } from '@testing-library/react-native';

import LigacoesAtendidas from '../app/ligacoes-atendidas';
import { atendidas } from '../modules/protecao-android';

jest.mock('../modules/protecao-android', () => ({ atendidas: jest.fn() }));
jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));

const lista = atendidas as jest.Mock;

describe('ligações atendidas', () => {
  it('lista vazia', async () => {
    lista.mockReturnValue([]);
    await render(<LigacoesAtendidas />);
    expect(screen.getByText('Nenhuma ligação ainda.')).toBeTruthy();
  });

  it('mostra tipo, número e frase de cada item', async () => {
    lista.mockReturnValue([
      { tipo: 'golpe_barrado', numero: '+5511988880001', frase: 'Pediu um código.', quando: 2000 },
      { tipo: 'desistiu', numero: null, frase: null, quando: 1000 },
    ]);
    await render(<LigacoesAtendidas />);
    expect(screen.getByText('A assistente não deixou passar')).toBeTruthy();
    expect(screen.getByText('(11) 98888-0001')).toBeTruthy();
    expect(screen.getByText('Pediu um código.')).toBeTruthy();
    expect(screen.getByText('Desligou antes de dizer quem era')).toBeTruthy();
    expect(screen.getByText('Número oculto')).toBeTruthy();
  });
});
