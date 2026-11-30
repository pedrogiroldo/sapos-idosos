import { definirAssistente } from '../modules/protecao-android';
import { alternarAssistente, lembrarConfig } from '../src/assistente';

jest.mock('../modules/protecao-android', () => ({ definirAssistente: jest.fn() }));

describe('alternarAssistente', () => {
  it('sem configuração lembrada usa o padrão', () => {
    alternarAssistente(true);
    expect(definirAssistente).toHaveBeenLastCalledWith({ ligada: true, numeroAssistente: null, contaDeTeste: false });
  });
  it('mantém a configuração lembrada', () => {
    lembrarConfig({ numeroAssistente: '+551140000000', contaDeTeste: true });
    alternarAssistente(false);
    expect(definirAssistente).toHaveBeenLastCalledWith({ ligada: false, numeroAssistente: '+551140000000', contaDeTeste: true });
  });
});
