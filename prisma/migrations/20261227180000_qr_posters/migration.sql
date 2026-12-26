-- CreateTable
CREATE TABLE "QrPoster" (
    "id" UUID NOT NULL,
    "ownerId" TEXT NOT NULL,
    "linkId" UUID NOT NULL,
    "template" VARCHAR(20) NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "content" JSONB NOT NULL,
    "logoId" UUID,
    "tag" VARCHAR(30),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "QrPoster_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "QrPoster_ownerId_createdAt_idx" ON "QrPoster"("ownerId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "QrPoster_logoId_idx" ON "QrPoster"("logoId");

-- CreateIndex
CREATE UNIQUE INDEX "QrPoster_linkId_tag_key" ON "QrPoster"("linkId", "tag");

-- AddForeignKey
ALTER TABLE "QrPoster" ADD CONSTRAINT "QrPoster_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QrPoster" ADD CONSTRAINT "QrPoster_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "Link"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QrPoster" ADD CONSTRAINT "QrPoster_logoId_fkey" FOREIGN KEY ("logoId") REFERENCES "QrLogo"("id") ON DELETE SET NULL ON UPDATE CASCADE;
