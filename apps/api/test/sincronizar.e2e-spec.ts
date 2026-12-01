import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { GanchosPush } from '../src/push/ganchos-push.js';
import { limparModoResponsavel, novoDispositivo } from './ajuda.js';

const estado = { telaInicial: true, triagem: true, avisar: true, encerrar: false };
const evento = (id: string) => ({
  id,
  tipo: 'ligacao_avisada',
  ocorridoEm: '2026-11-29T13:12:00.000Z',
  dados: { tipoGolpe: 'falso_banco' },
});
const corpo = (mudanca: object = {}) => ({
  estado,
  regraAtual: 'avisar',
  versaoBase: 3,
  versaoConfig: 0,
  eventos: [],
  ...mudanca,
});

describe('POST /sincronizar (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let idoso: { token: string; id: string };
  const sincronizar = (c: object, token = idoso.token) =>
    request(app.getHttpServer()).post('/sincronizar').set('Authorization', `Bearer ${token}`).send(c);

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
  });
  beforeEach(async () => {
    vi.restoreAllMocks();
    await limparModoResponsavel(app);
    idoso = await novoDispositivo(app, 'idoso');
  });
  afterAll(() => app.close());

  it('grava estado, regra, versão da base e quando foi visto', async () => {
    const antes = Date.now();
    await sincronizar(corpo({ regraAtual: 'bloquear' })).expect(200);
    const d = await prisma.dispositivo.findUniqueOrThrow({ where: { id: idoso.id } });
    expect(d.estado).toEqual(estado);
    expect(d.regraAtual).toBe('bloquear');
    expect(d.versaoBase).toBe(3);
    expect(d.vistoEm!.getTime()).toBeGreaterThanOrEqual(antes - 1000);
  });

  it('manda a configuração só quando é mais nova que a do celular', async () => {
    await request(app.getHttpServer())
      .post('/pareamentos')
      .set('Authorization', `Bearer ${idoso.token}`)
      .send({ regra: 'bloquear' })
      .expect(201);
    const nova = await sincronizar(corpo({ versaoConfig: 0 })).expect(200);
    expect(nova.body.config).toEqual({
      versao: 1,
      regraLigacoes: 'bloquear',
      numerosExtras: [],
      funcoes: ['ligar', 'mensagens', 'fotos', 'camera'],
      contatos: [],
    });
    const igual = await sincronizar(corpo({ versaoConfig: 1 })).expect(200);
    expect(igual.body.config).toBeNull();
  });

  it('celular com versão maior que a do servidor (banco refeito) recebe a do servidor', async () => {
    await request(app.getHttpServer())
      .post('/pareamentos')
      .set('Authorization', `Bearer ${idoso.token}`)
      .send({ regra: 'bloquear' })
      .expect(201);
    const r = await sincronizar(corpo({ versaoConfig: 5 })).expect(200);
    expect(r.body.config).toMatchObject({ versao: 1, regraLigacoes: 'bloquear' });
  });

  it('sem configuração ainda, config é null', async () => {
    expect((await sincronizar(corpo()).expect(200)).body).toEqual({ eventosRecebidos: [], config: null, destravar: null });
  });

  describe('código de destravar', () => {
    const parear = async () => {
      const responsavel = await novoDispositivo(app, 'responsavel');
      const http = () => request(app.getHttpServer());
      const { body } = await http()
        .post('/pareamentos')
        .set('Authorization', `Bearer ${idoso.token}`)
        .send({ regra: 'avisar' })
        .expect(201);
      await http()
        .post(`/pareamentos/${body.codigo}/aceitar`)
        .set('Authorization', `Bearer ${responsavel.token}`)
        .send({ apelido: 'Mãe' })
        .expect(201);
    };

    it('a resposta traz sal e hash, nunca o código', async () => {
      await parear();
      const r = await sincronizar(corpo()).expect(200);
      expect(r.body.destravar).toEqual({ sal: expect.any(String), hash: expect.any(String) });
      const d = await prisma.dispositivo.findUniqueOrThrow({ where: { id: idoso.id } });
      expect(JSON.stringify(r.body)).not.toContain(d.codigoDestravar!);
    });

    it('idoso pareado antes da mudança, sem código no banco, recebe destravar e o banco ganha o código', async () => {
      await parear();
      await prisma.dispositivo.update({
        where: { id: idoso.id },
        data: { codigoDestravar: null, salDestravar: null, hashDestravar: null },
      });
      const r = await sincronizar(corpo()).expect(200);
      expect(r.body.destravar).toEqual({ sal: expect.any(String), hash: expect.any(String) });
      const d = await prisma.dispositivo.findUniqueOrThrow({ where: { id: idoso.id } });
      expect(d.codigoDestravar).toMatch(/^\d{4}$/);
      expect(r.body.destravar.hash).toBe(d.hashDestravar);
      expect(JSON.stringify(r.body)).not.toContain(d.codigoDestravar!);
    });
  });

  it('eventos repetidos não duplicam e os dois envios confirmam o id', async () => {
    const r1 = await sincronizar(corpo({ eventos: [evento('e1')] })).expect(200);
    const r2 = await sincronizar(corpo({ eventos: [evento('e1'), evento('e2')] })).expect(200);
    expect(r1.body.eventosRecebidos).toEqual(['e1']);
    expect(r2.body.eventosRecebidos).toEqual(['e1', 'e2']);
    expect(await prisma.evento.count()).toBe(2);
    const e1 = await prisma.evento.findUniqueOrThrow({ where: { id: 'e1' } });
    expect(e1).toMatchObject({ idosoId: idoso.id, tipo: 'ligacao_avisada', dados: { tipoGolpe: 'falso_banco' } });
  });

  it('evento de tipo desconhecido dá 400 e nada é gravado', async () => {
    await sincronizar(
      corpo({ eventos: [evento('ok'), { ...evento('x'), tipo: 'inventado' }], regraAtual: 'bloquear' }),
    ).expect(400);
    expect(await prisma.evento.count()).toBe(0);
    expect((await prisma.dispositivo.findUniqueOrThrow({ where: { id: idoso.id } })).vistoEm).toBeNull();
  });

  it('o gancho de push recebe só os eventos novos', async () => {
    const espia = vi.spyOn(app.get(GanchosPush), 'aoReceberEventos');
    await sincronizar(corpo({ eventos: [evento('e1')] })).expect(200);
    await sincronizar(corpo({ eventos: [evento('e1'), evento('e2')] })).expect(200);
    expect(espia).toHaveBeenCalledTimes(2);
    expect(espia.mock.calls[1][0]).toBe(idoso.id);
    expect(espia.mock.calls[1][1].map((e) => e.id)).toEqual(['e2']);
  });

  it('o celular do responsável não sincroniza', async () => {
    const r = await novoDispositivo(app, 'responsavel');
    await sincronizar(corpo(), r.token).expect(403);
  });
});
