-- Bio pages: five new tables. Nothing that exists changes, so the version before this one goes on working.
-- CreateTable
CREATE TABLE "BioPage" (
    "id" UUID NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" VARCHAR(30) NOT NULL,
    "title" VARCHAR(60),
    "about" VARCHAR(160),
    "photoId" UUID,
    "showCounts" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "publishedAt" TIMESTAMPTZ(3),
    "blockedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "BioPage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BioItem" (
    "id" UUID NOT NULL,
    "pageId" UUID NOT NULL,
    "linkId" UUID NOT NULL,
    "title" VARCHAR(80) NOT NULL,
    "position" SMALLINT NOT NULL,
    "hiddenAt" TIMESTAMPTZ(3),
    "removedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BioItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BioName" (
    "shape" VARCHAR(30) NOT NULL,
    "name" VARCHAR(30) NOT NULL,
    "pageId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BioName_pkey" PRIMARY KEY ("shape")
);

-- CreateTable
CREATE TABLE "BioPhoto" (
    "id" UUID NOT NULL,
    "pageId" UUID NOT NULL,
    "publicId" VARCHAR(120) NOT NULL,
    "bytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "erasedAt" TIMESTAMPTZ(3),

    CONSTRAINT "BioPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PageReport" (
    "id" UUID NOT NULL,
    "pageId" UUID NOT NULL,
    "reason" "ReportReason" NOT NULL,
    "details" VARCHAR(1000),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMPTZ(3),

    CONSTRAINT "PageReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BioPage_ownerId_key" ON "BioPage"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "BioPage_photoId_key" ON "BioPage"("photoId");

-- CreateIndex
CREATE INDEX "BioItem_linkId_idx" ON "BioItem"("linkId");

-- CreateIndex
CREATE UNIQUE INDEX "BioItem_pageId_linkId_key" ON "BioItem"("pageId", "linkId");

-- CreateIndex
CREATE INDEX "BioName_pageId_idx" ON "BioName"("pageId");

-- CreateIndex
CREATE UNIQUE INDEX "BioPhoto_publicId_key" ON "BioPhoto"("publicId");

-- CreateIndex
CREATE INDEX "BioPhoto_pageId_idx" ON "BioPhoto"("pageId");

-- CreateIndex
CREATE INDEX "PageReport_closedAt_id_idx" ON "PageReport"("closedAt", "id");

-- CreateIndex
CREATE INDEX "PageReport_pageId_idx" ON "PageReport"("pageId");

-- AddForeignKey
ALTER TABLE "BioPage" ADD CONSTRAINT "BioPage_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BioPage" ADD CONSTRAINT "BioPage_photoId_fkey" FOREIGN KEY ("photoId") REFERENCES "BioPhoto"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BioItem" ADD CONSTRAINT "BioItem_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "BioPage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BioItem" ADD CONSTRAINT "BioItem_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "Link"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BioName" ADD CONSTRAINT "BioName_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "BioPage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BioPhoto" ADD CONSTRAINT "BioPhoto_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "BioPage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PageReport" ADD CONSTRAINT "PageReport_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "BioPage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

