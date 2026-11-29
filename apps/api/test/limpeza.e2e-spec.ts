import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { App } from 'supertest/types.js';

import { AppModule } from '../src/app.module.js';
import { LimpezaChamadas } from '../src/chamadas/limpeza.js';
import { TELEFONIA } from '../src/chamadas/tipos.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { criarDispositivo, doTeste, limparChamadas } from './apoio-chamadas.js';

const DIA = 24 * 60 * 60 * 1000;

describe('LimpezaChamadas (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let limpeza: LimpezaChamadas;
  let dispositivoId: string;
  const agora = new Date();
  const ha = (dias: number) => new Date(agora.getTime() - dias * DIA);

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TELEFONIA)
      .useValue({ ligar: async () => ({ sid: 'CA_FALSO_1' }), desligar: async () => undefined })
      .compile();
    app = modulo.createNestApplication<INestApplication<App>>();
    await app.init();
    prisma = app.get(PrismaService);
    limpeza = app.get(LimpezaChamadas);
    await limparChamadas(prisma);
    dispositivoId = (await criarDispositivo(app)).id;
  });

  afterAll(async () => {
    await limparChamadas(prisma);
    await app.close();
  });

  beforeEach(async () => {
    await prisma.testeInstalacao.deleteMany({ where: doTeste() });
    await prisma.eventoChamada.deleteMany({ where: doTeste() });
    await prisma.chamadaAssistida.deleteMany({ where: doTeste() });
  });

  it('apaga o que tem mais de 30 dias e guarda o resto', async () => {
    await prisma.chamadaAssistida.createMany({
      data: [
        { id: 'velha', dispositivoId, estado: 'encerrada', criadaEm: ha(31) },
        { id: 'nova', dispositivoId, estado: 'encerrada', criadaEm: ha(29) },
      ],
    });
    await prisma.eventoChamada.createMany({
      data: [
        { id: 'ev-velho', dispositivoId, tipo: 'golpe_barrado', criadoEm: ha(31) },
        { id: 'ev-novo', dispositivoId, tipo: 'golpe_barrado', criadoEm: ha(29) },
      ],
    });
    await prisma.testeInstalacao.createMany({
      data: [
        { id: 'te-velho', dispositivoId, criadoEm: ha(31) },
        { id: 'te-novo', dispositivoId, criadoEm: ha(29) },
      ],
    });

    expect(await limpeza.limpar(agora)).toEqual({ chamadas: 1, eventos: 1 });

    expect((await prisma.chamadaAssistida.findMany({ where: doTeste() })).map((c) => c.id)).toEqual(['nova']);
    expect((await prisma.eventoChamada.findMany({ where: doTeste() })).map((e) => e.id)).toEqual(['ev-novo']);
    expect((await prisma.testeInstalacao.findMany({ where: doTeste() })).map((t) => t.id)).toEqual(['te-novo']);
  });

  it('sem nada velho não apaga nada', async () => {
    expect(await limpeza.limpar(agora)).toEqual({ chamadas: 0, eventos: 0 });
  });
});
