-- CreateTable
CREATE TABLE "LinkImage" (
    "id" UUID NOT NULL,
    "linkId" UUID NOT NULL,
    "ownerId" TEXT NOT NULL,
    "title" VARCHAR(100),
    "publicId" VARCHAR(120) NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "bytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "erasedAt" TIMESTAMPTZ(3),

    CONSTRAINT "LinkImage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LinkImage_linkId_key" ON "LinkImage"("linkId");

-- CreateIndex
CREATE UNIQUE INDEX "LinkImage_publicId_key" ON "LinkImage"("publicId");

-- CreateIndex
CREATE INDEX "LinkImage_ownerId_idx" ON "LinkImage"("ownerId");

-- AddForeignKey
ALTER TABLE "LinkImage" ADD CONSTRAINT "LinkImage_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LinkImage" ADD CONSTRAINT "LinkImage_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "Link"("id") ON DELETE CASCADE ON UPDATE CASCADE;

