-- CreateTable
CREATE TABLE "Dispositivo" (
    "id" TEXT NOT NULL,
    "chaveHash" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Dispositivo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConfigChamadas" (
    "dispositivoId" TEXT NOT NULL,
    "telefone" TEXT NOT NULL,
    "tratamento" TEXT NOT NULL,
    "ativa" BOOLEAN NOT NULL,

    CONSTRAINT "ConfigChamadas_pkey" PRIMARY KEY ("dispositivoId")
);

-- CreateTable
CREATE TABLE "ChamadaAssistida" (
    "id" TEXT NOT NULL,
    "dispositivoId" TEXT NOT NULL,
    "numeroOrigem" TEXT,
    "sidTwilio" TEXT,
    "estado" TEXT NOT NULL,
    "decisao" TEXT,
    "frase" TEXT,
    "resultado" TEXT,
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "encerradaEm" TIMESTAMP(3),

    CONSTRAINT "ChamadaAssistida_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventoChamada" (
    "id" TEXT NOT NULL,
    "dispositivoId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "numeroOrigem" TEXT,
    "frase" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventoChamada_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Dispositivo_chaveHash_key" ON "Dispositivo"("chaveHash");

-- CreateIndex
CREATE UNIQUE INDEX "ChamadaAssistida_sidTwilio_key" ON "ChamadaAssistida"("sidTwilio");

-- CreateIndex
CREATE INDEX "ChamadaAssistida_dispositivoId_criadaEm_idx" ON "ChamadaAssistida"("dispositivoId", "criadaEm");

-- CreateIndex
CREATE INDEX "EventoChamada_dispositivoId_criadoEm_idx" ON "EventoChamada"("dispositivoId", "criadoEm");
