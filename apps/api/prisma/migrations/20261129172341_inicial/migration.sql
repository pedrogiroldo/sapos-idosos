-- CreateTable
CREATE TABLE "NumeroDenunciado" (
    "id" SERIAL NOT NULL,
    "numero" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "contagem" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "NumeroDenunciado_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BaseVersao" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "versao" INTEGER NOT NULL,

    CONSTRAINT "BaseVersao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Verificacao" (
    "id" SERIAL NOT NULL,
    "textoMascarado" TEXT NOT NULL,
    "veredito" TEXT NOT NULL,
    "tipo" TEXT,
    "origem" TEXT NOT NULL,
    "canal" TEXT NOT NULL,
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Verificacao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "NumeroDenunciado_numero_key" ON "NumeroDenunciado"("numero");
