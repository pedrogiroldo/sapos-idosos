// Mocks compartilhados pelos testes do modo responsável.
export const mockCliente = () => {
  class SemInternet extends Error {}
  class ErroApi extends Error {
    constructor(
      readonly status: number,
      mensagem: string,
    ) {
      super(mensagem);
    }
  }
  return { api: jest.fn(), SemInternet, ErroApi };
};
