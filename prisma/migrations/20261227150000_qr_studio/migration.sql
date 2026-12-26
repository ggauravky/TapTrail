-- CreateTable
CREATE TABLE "QrStyle" (
    "id" UUID NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "design" JSONB NOT NULL,
    "logoId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "QrStyle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QrLogo" (
    "id" UUID NOT NULL,
    "ownerId" TEXT NOT NULL,
    "png" BYTEA NOT NULL,
    "hash" CHAR(64) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QrLogo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BrandKit" (
    "ownerId" TEXT NOT NULL,
    "colors" JSONB NOT NULL,
    "logoId" UUID,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "BrandKit_pkey" PRIMARY KEY ("ownerId")
);

-- CreateIndex
CREATE INDEX "QrStyle_ownerId_createdAt_idx" ON "QrStyle"("ownerId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "QrStyle_logoId_idx" ON "QrStyle"("logoId");

-- CreateIndex
CREATE UNIQUE INDEX "QrLogo_ownerId_hash_key" ON "QrLogo"("ownerId", "hash");

-- CreateIndex
CREATE INDEX "BrandKit_logoId_idx" ON "BrandKit"("logoId");

-- AddForeignKey
ALTER TABLE "QrStyle" ADD CONSTRAINT "QrStyle_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QrStyle" ADD CONSTRAINT "QrStyle_logoId_fkey" FOREIGN KEY ("logoId") REFERENCES "QrLogo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QrLogo" ADD CONSTRAINT "QrLogo_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrandKit" ADD CONSTRAINT "BrandKit_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrandKit" ADD CONSTRAINT "BrandKit_logoId_fkey" FOREIGN KEY ("logoId") REFERENCES "QrLogo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

