-- CreateTable
CREATE TABLE "TesteInstalacao" (
    "id" TEXT NOT NULL,
    "dispositivoId" TEXT NOT NULL,
    "passou" BOOLEAN,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TesteInstalacao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TesteInstalacao_dispositivoId_criadoEm_idx" ON "TesteInstalacao"("dispositivoId", "criadoEm");
