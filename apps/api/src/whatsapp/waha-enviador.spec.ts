import { ErroWaha, WahaEnviador } from './waha-enviador.js';

const CHAT = '5511900000099@c.us';

function resposta(ok: boolean, status = ok ? 201 : 500, corpo = '') {
  return { ok, status, text: () => Promise.resolve(corpo) };
}

describe('WahaEnviador', () => {
  const fetchFalso = vi.fn();

  beforeEach(() => {
    fetchFalso.mockReset();
    vi.stubGlobal('fetch', fetchFalso);
    vi.stubEnv('WAHA_URL', 'http://waha.teste/');
    vi.stubEnv('WAHA_API_KEY', 'chave-teste');
    vi.stubEnv('WAHA_SESSAO', '');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('marca como lido e depois envia o texto', async () => {
    fetchFalso.mockResolvedValue(resposta(true));
    await new WahaEnviador().enviar(CHAT, 'oi');

    expect(fetchFalso).toHaveBeenCalledTimes(2);
    const [[urlVisto, visto], [urlTexto, texto]] = fetchFalso.mock.calls;
    expect(urlVisto).toBe('http://waha.teste/api/sendSeen');
    expect(urlTexto).toBe('http://waha.teste/api/sendText');
    for (const opcoes of [visto, texto]) {
      expect(opcoes.method).toBe('POST');
      expect(opcoes.headers).toMatchObject({ 'X-Api-Key': 'chave-teste', 'Content-Type': 'application/json' });
      expect(opcoes.signal).toBeInstanceOf(AbortSignal);
    }
    expect(JSON.parse(visto.body)).toEqual({ session: 'default', chatId: CHAT });
    expect(JSON.parse(texto.body)).toEqual({ session: 'default', chatId: CHAT, text: 'oi' });
  });

  it('falha no sendSeen não impede o envio', async () => {
    fetchFalso.mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce(resposta(true));
    await expect(new WahaEnviador().enviar(CHAT, 'oi')).resolves.toBeUndefined();
    expect(fetchFalso.mock.calls[1][0]).toBe('http://waha.teste/api/sendText');
  });

  it('sendText com erro lança ErroWaha com o status, sem o corpo', async () => {
    fetchFalso
      .mockResolvedValueOnce(resposta(true))
      .mockResolvedValueOnce(resposta(false, 422, 'chatId 5511900000099 inválido'));
    const erro = await new WahaEnviador().enviar(CHAT, 'oi').catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroWaha);
    expect((erro as ErroWaha).code).toBe(422);
    expect((erro as ErroWaha).message).not.toContain('5511900000099');
  });
});
