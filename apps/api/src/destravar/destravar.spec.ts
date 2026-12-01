import { derivar, garantirCodigo, sortearCodigo } from './destravar.js';

type Linha = { codigoDestravar: string | null; salDestravar: string | null; hashDestravar: string | null };

// Banco de mentira: só o que garantirCodigo usa.
function bancoFalso(linhas: Linha[], contagens: number[]) {
  const findUniqueOrThrow = vi.fn(async () => (linhas.length > 1 ? linhas.shift() : linhas[0]));
  const updateMany = vi.fn(async () => ({ count: contagens.shift() ?? 0 }));
  return { db: { dispositivo: { findUniqueOrThrow, updateMany } } as never, findUniqueOrThrow, updateMany };
}

describe('código de destravar', () => {
  it('bate com o vetor de teste compartilhado com o Kotlin', () => {
    expect(derivar('1234', 'AAECAwQFBgcICQoLDA0ODw==').hash).toBe('hp5sg1DFvrCsw5n7qsO2DSIEM4lrJqZHc00NjxWG4fo=');
  });

  it('sorteia sempre 4 dígitos, com zeros à esquerda', () => {
    for (let i = 0; i < 200; i++) expect(sortearCodigo()).toMatch(/^\d{4}$/);
  });

  it('sorteia um sal de 16 bytes quando não recebe sal', () => {
    expect(Buffer.from(derivar('0042').sal, 'base64')).toHaveLength(16);
  });

  it('dá sais diferentes para o mesmo código', () => {
    expect(derivar('1234').sal).not.toBe(derivar('1234').sal);
  });
});

describe('garantirCodigo', () => {
  const vazio: Linha = { codigoDestravar: null, salDestravar: null, hashDestravar: null };
  const pela_metade: Linha = { codigoDestravar: '1234', salDestravar: null, hashDestravar: null };

  it('com código mas sem sal ou hash, grava um código novo completo', async () => {
    const { db, updateMany } = bancoFalso([pela_metade], [1]);
    const r = await garantirCodigo(db, 'i1');
    expect(r.codigo).toMatch(/^\d{4}$/);
    expect(r.hash).toBe(derivar(r.codigo, r.sal).hash);
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'i1', OR: [{ codigoDestravar: null }, { salDestravar: null }, { hashDestravar: null }] },
      }),
    );
  });

  it('se outra chamada gravou antes, devolve o código dela', async () => {
    const completo: Linha = { codigoDestravar: '0042', salDestravar: 's', hashDestravar: 'h' };
    const { db } = bancoFalso([vazio, completo], [0]);
    await expect(garantirCodigo(db, 'i1')).resolves.toEqual({ codigo: '0042', sal: 's', hash: 'h' });
  });

  it('tenta de novo uma vez só e depois falha (não fica em laço)', async () => {
    const { db, findUniqueOrThrow, updateMany } = bancoFalso([pela_metade], [0, 0, 0]);
    await expect(garantirCodigo(db, 'i1')).rejects.toThrow();
    expect(findUniqueOrThrow).toHaveBeenCalledTimes(2);
    expect(updateMany).toHaveBeenCalledTimes(2);
  });
});
